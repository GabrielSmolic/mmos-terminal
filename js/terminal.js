// ---------------------------------------------------------------------------
// terminal.js — "ekran i tipkovnica" terminala.
// Ovdje nema nijedne naredbe: samo ispis, unos, prompt, pitanja (yes/no),
// Ctrl+C i lažni pad sustava. Naredbe žive u commands.js, a main.js ih spaja.
// ---------------------------------------------------------------------------

const output = document.getElementById("output");
const form = document.getElementById("prompt-line");
const input = document.getElementById("cmd");
const promptEl = document.getElementById("prompt");
const mirror = document.getElementById("mirror");
const crashEl = document.getElementById("crash");

// Najviše redaka u ispisu. `yes` piše beskonačno, pa stare retke brišemo
// da se browser ne uguši.
const MAX_LINES = 1500;

let promptParts = [];     // trenutni prompt, npr. [{text:"guest@mmos", cls:"p-user"}, ...]
let pendingAsk = null;    // { question, resolve } dok terminal čeka odgovor na pitanje
let controller = null;    // AbortController naredbe koja upravo radi (za Ctrl+C)
let busy = false;         // radi li upravo neka naredba
let highlighter = (text) => [{ text }];  // main.js postavlja pravo bojanje

// Callbackovi koje postavlja main.js.
let onCommand = async () => {};
let onTab = () => {};
let onHistory = () => null;

// --- Ispis -------------------------------------------------------------------
// Sav tekst ide kroz textContent, nikad innerHTML: ništa iz unosa se ne
// tumači kao HTML.

function trim() {
  while (output.childElementCount > MAX_LINES) output.firstChild.remove();
}

function makeLine(cls) {
  const div = document.createElement("div");
  div.className = cls ? `line ${cls}` : "line";
  return div;
}

// Jedan redak u više boja: parts = [{ text, cls }, ...]
// Dio s `href` postaje poveznica (samo https) koja se otvara u novoj kartici.
function appendParts(div, parts) {
  for (const p of parts) {
    if (p.href?.startsWith("https://")) {
      const a = document.createElement("a");
      a.href = p.href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = p.text;
      div.append(a);
    } else if (p.cls) {
      const span = document.createElement("span");
      span.className = p.cls;
      span.textContent = p.text;
      div.append(span);
    } else {
      div.append(p.text);
    }
  }
}

export const term = {
  line(text = "", cls = "") {
    const div = makeLine(cls);
    div.textContent = text;
    output.appendChild(div);
    trim();
    return div;
  },

  lines(list, cls = "") {
    list.forEach((text) => term.line(text, cls));
  },

  parts(parts) {
    const div = makeLine("");
    appendParts(div, parts);
    output.appendChild(div);
    trim();
    return div;
  },

  clear() {
    output.replaceChildren();
  },

  scroll() {
    window.scrollTo(0, document.body.scrollHeight);
  },

  // Čekanje koje se može prekinuti s Ctrl+C (signal).
  sleep(ms, signal) {
    return new Promise((resolve) => {
      if (signal?.aborted) return resolve();
      const abort = () => { clearTimeout(id); resolve(); };
      const id = setTimeout(() => {
        signal?.removeEventListener("abort", abort); // animacije čekaju tisuće puta
        resolve();
      }, ms);
      signal?.addEventListener("abort", abort, { once: true });
    });
  },

  // Postavi prompt (guest@mmos:~$). parts kao kod term.parts().
  setPrompt(parts) {
    promptParts = parts;
    if (!pendingAsk) renderPrompt(parts);
  },

  // Pitaj korisnika nešto i vrati odgovor (string), ili null ako je pritisnuo Ctrl+C.
  ask(question) {
    return new Promise((resolve) => {
      pendingAsk = { question, resolve };
      renderPrompt([{ text: `${question} ` }]);
      showInput();
    });
  },

  // Lažni pad sustava: crni ekran s porukom, pa "ponovno pokretanje".
  async crash(lines, ms = 3500) {
    crashEl.textContent = lines.join("\n");
    crashEl.hidden = false;
    form.hidden = true;
    await term.sleep(ms);
    crashEl.hidden = true;
    term.clear();
  },

  setHighlighter(fn) { highlighter = fn; },
  onCommand(fn) { onCommand = fn; },
  onTab(fn) { onTab = fn; },
  onHistory(fn) { onHistory = fn; },
};

// --- Unos ----------------------------------------------------------------------

function renderPrompt(parts) {
  promptEl.replaceChildren();
  appendParts(promptEl, parts);
}

function renderMirror() {
  mirror.replaceChildren();
  const parts = pendingAsk ? [{ text: input.value }] : highlighter(input.value);
  appendParts(mirror, parts);
  mirror.scrollLeft = input.scrollLeft; // dugi unos: zrcalo prati pomak polja
}

function showInput() {
  form.hidden = false;
  input.value = "";
  renderMirror();
  input.focus();
  term.scroll();
}

// Prepiši trenutni prompt + unos u ispis (kao što pravi terminal ostavlja trag).
function echo(parts, text, suffix = "") {
  const div = makeLine("echo");
  appendParts(div, parts);
  appendParts(div, highlighter(text));
  if (suffix) div.append(suffix);
  output.appendChild(div);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault(); // forma ne smije ponovno učitati stranicu
  const text = input.value;

  // Odgovor na pitanje (npr. rm: are you sure?)
  if (pendingAsk) {
    const { question, resolve } = pendingAsk;
    pendingAsk = null;
    term.line(`${question} ${text}`);
    form.hidden = true;
    resolve(text);
    return;
  }
  if (busy) return;

  echo(promptParts, text);
  form.hidden = true;
  busy = true;
  controller = new AbortController();
  try {
    await onCommand(text, controller.signal);
  } catch (err) {
    term.line(`mmosh: internal error: ${err.message}`, "error");
  }
  busy = false;
  controller = null;
  renderPrompt(promptParts);
  showInput();
});

input.addEventListener("input", renderMirror);
input.addEventListener("scroll", renderMirror);

input.addEventListener("keydown", (event) => {
  if (pendingAsk) return; // u pitanju nema povijesti ni Tab dopunjavanja

  if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    event.preventDefault();
    const value = onHistory(event.key === "ArrowUp" ? -1 : 1);
    if (value !== null) {
      input.value = value;
      renderMirror();
    }
  } else if (event.key === "Tab") {
    event.preventDefault();
    const result = onTab(input.value);
    if (typeof result === "string") {
      input.value = result;
      renderMirror();
    }
  }
});

// Ctrl+C: prekida naredbu ili pitanje, kao u Linuxu. Ako je tekst označen,
// Ctrl+C ostaje običan "kopiraj".
document.addEventListener("keydown", (event) => {
  if (!(event.ctrlKey && event.key.toLowerCase() === "c")) return;
  if (window.getSelection().toString()) return;
  if (event.target.closest?.(".tw")) return; // u pisaćoj mašini se izlazi s ESC
  event.preventDefault();

  if (pendingAsk) {
    const { question, resolve } = pendingAsk;
    pendingAsk = null;
    term.line(`${question} ${input.value}^C`);
    form.hidden = true;
    resolve(null);
  } else if (busy) {
    term.line("^C");
    controller?.abort();
  } else {
    echo(promptParts, input.value, "^C");
    input.value = "";
    renderMirror();
    term.scroll();
  }
});

// Klik bilo gdje vraća fokus na unos (osim kad se označava tekst).
document.addEventListener("click", () => {
  if (!window.getSelection().toString()) input.focus();
});
