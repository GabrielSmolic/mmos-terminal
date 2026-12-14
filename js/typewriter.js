// ---------------------------------------------------------------------------
// typewriter.js — uređivač teksta koji zvuči kao pisaća mašina.
// ESC otvara redak za naredbu: "save" sprema i izlazi, "no" izlazi bez spremanja.
// Zvukovi se računaju u pregledniku (Web Audio), nema zvučnih datoteka.
// ---------------------------------------------------------------------------

import { session, normalize, getNode, parentOf, baseName, writeFile } from "./state.js";
import { el } from "./windows.js";

// --- Zvuk ------------------------------------------------------------------------

function createSounds() {
  const Audio = window.AudioContext ?? window.webkitAudioContext;
  if (!Audio) return { key() {}, erase() {}, bell() {}, close() {} };
  const ctx = new Audio();

  // Kratak šum, osnova za udarac tipke o papir.
  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.06), ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  // Glasnoća koja brzo padne na nulu.
  const fade = (volume, seconds) => {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    gain.connect(ctx.destination);
    return gain;
  };

  // Udarac: šum propušten kroz filtar i tihi niski "tup". Niža frekvencija = dublji zvuk.
  const strike = (frequency, thump) => {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.playbackRate.value = 0.9 + Math.random() * 0.2; // svaki udarac malo drukčiji
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = frequency;
    source.connect(filter).connect(fade(0.9, 0.05));
    source.start();

    const body = ctx.createOscillator();
    body.frequency.value = thump;
    body.connect(fade(0.25, 0.06));
    body.start();
    body.stop(ctx.currentTime + 0.07);
  };

  return {
    key: () => strike(2600, 170),
    erase: () => strike(900, 85),
    bell() {
      // "Čing" na kraju retka: dva visoka tona koja dugo odzvanjaju.
      for (const [frequency, volume] of [[2093, 0.22], [4186, 0.08]]) {
        const tone = ctx.createOscillator();
        tone.frequency.value = frequency;
        tone.connect(fade(volume, 1.1));
        tone.start();
        tone.stop(ctx.currentTime + 1.15);
      }
    },
    close: () => ctx.close(),
  };
}

// --- Spremanje ----------------------------------------------------------------------

// Vrati tekst greške ili null ako se na tu putanju može spremiti.
function checkPath(abs) {
  if (abs === "/" || getNode(abs)?.type === "dir") return "That is a directory. Paper doesn't go there.";
  if (abs.startsWith("/root/")) return "/root: Permission denied";
  if (getNode(parentOf(abs))?.type !== "dir") return "No such directory.";
  return null;
}

// --- Uređivač -----------------------------------------------------------------------

// Otvori uređivač. Vraća { saved: putanja ili null } ili { error: tekst }.
export function openTypewriter(target, signal) {
  let abs = target ? normalize(target, session.cwd) : null;
  if (abs) {
    const error = checkPath(abs);
    if (error) return Promise.resolve({ error });
  }

  return new Promise((resolve) => {
    const sounds = createSounds();
    const title = el("div", { className: "tw-title" });
    const paper = el("textarea", { className: "tw-paper", spellcheck: false, ariaLabel: "Paper" });
    const message = el("span");
    const command = el("input", { type: "text", className: "tw-cmd", spellcheck: false, autocomplete: "off", ariaLabel: "Command" });
    const bar = el("form", { className: "tw-bar" }, message, command);
    const screen = el("div", { className: "tw" }, title, paper, bar);
    const HINT = "ESC, then: save = save and exit, no = exit without saving";
    let askingName = false;

    const write = () => {
      askingName = false;
      command.value = "";
      command.hidden = true;
      message.textContent = HINT;
      paper.focus();
    };
    const ask = (text) => {
      command.value = "";
      command.hidden = false;
      message.textContent = text;
      command.focus();
    };
    const finish = (saved) => {
      signal.removeEventListener("abort", abort);
      sounds.close();
      screen.remove();
      resolve({ saved });
    };
    const abort = () => finish(null);
    const saveAndExit = () => {
      writeFile(abs, paper.value);
      finish(abs);
    };

    title.textContent = `typewriter: ${abs ? baseName(abs) : "(blank page)"}`;
    paper.value = (abs && getNode(abs)?.content) || "";

    paper.addEventListener("input", (event) => {
      const type = event.inputType ?? "";
      if (type === "insertLineBreak" || type === "insertParagraph") sounds.bell();
      else if (type.startsWith("delete")) sounds.erase();
      else sounds.key();
    });
    screen.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (command.hidden) ask("save / no:");
      else write(); // drugi ESC vraća na papir
    });
    // Klik na papir dok je otvoren redak za naredbu također vraća na pisanje.
    paper.addEventListener("focus", () => { if (!command.hidden) write(); });

    bar.addEventListener("submit", (event) => {
      event.preventDefault();
      const text = command.value.trim();
      if (askingName) {
        if (!text) return ask("File name:");
        const candidate = normalize(text, session.cwd);
        const error = checkPath(candidate);
        if (error) return ask(`${error} File name:`);
        abs = candidate;
        return saveAndExit();
      }
      if (text.toLowerCase() === "no") return finish(null);
      if (text.toLowerCase() === "save") {
        if (abs) return saveAndExit();
        askingName = true;
        return ask("File name:");
      }
      ask(`'${text}'? It's either save or no:`);
    });

    signal.addEventListener("abort", abort, { once: true });
    document.body.append(screen);
    write();
  });
}
