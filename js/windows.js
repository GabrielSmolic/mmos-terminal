// ---------------------------------------------------------------------------
// windows.js — prozori iznad terminala: `customize` (boje) i potpis za
// `rm -rf /*`. Koriste <dialog>, pa Esc zatvara prozor, a fokus ostaje u njemu.
// ---------------------------------------------------------------------------

import { state, save } from "./state.js";

// Mali pomoćnik za izradu elemenata: el("button", { textContent: "OK" }, djeca...)
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// Otvori prozor i čekaj da se zatvori. Vraća "returnValue" prozora
// ("" ako je zatvoren s Esc ili Ctrl+C).
function openWindow(dialog, signal) {
  return new Promise((resolve) => {
    const abort = () => dialog.close("");
    signal.addEventListener("abort", abort, { once: true });
    dialog.addEventListener("close", () => {
      signal.removeEventListener("abort", abort);
      dialog.remove();
      resolve(dialog.returnValue);
    }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
  });
}

// --- Tema (boje) ------------------------------------------------------------------

const THEME = [
  { key: "user", variable: "--user-color", label: "Username", initial: "#16c60c" },
  { key: "cmd", variable: "--cmd-color", label: "Commands", initial: "#16c60c" },
  { key: "bg", variable: "--bg", label: "Background", initial: "#0c0c0c" },
];

const isColor = (value) => /^#[0-9a-f]{6}$/i.test(value ?? "");

// Je li boja svijetla (pa tekst mora biti taman)?
function isLight(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 140;
}

export function applyTheme(theme = state.theme ?? {}) {
  const root = document.documentElement.style;
  for (const { key, variable } of THEME) {
    if (isColor(theme[key])) root.setProperty(variable, theme[key]);
    else root.removeProperty(variable);
  }
  // Na svijetloj pozadini obični tekst postaje taman da ostane čitljiv.
  const light = isColor(theme.bg) && isLight(theme.bg);
  for (const [variable, value] of [["--fg", "#1e1e1e"], ["--dim", "#5a5a5a"], ["--yellow", "#7a5c00"]]) {
    if (light) root.setProperty(variable, value);
    else root.removeProperty(variable);
  }
}

// Vraća true ako su boje spremljene.
export async function openCustomize(signal) {
  const inputs = {};
  const current = () => Object.fromEntries(THEME.map(({ key }) => [key, inputs[key].value]));

  const rows = THEME.map(({ key, label, initial }) => {
    const value = isColor(state.theme?.[key]) ? state.theme[key] : initial;
    inputs[key] = el("input", { type: "color", value, oninput: () => applyTheme(current()) });
    return el("label", { className: "win-row" }, label, inputs[key]);
  });

  const dialog = el("dialog", { className: "win" });
  dialog.append(
    el("h2", { textContent: "customize" }),
    ...rows,
    el("div", { className: "win-buttons" },
      el("button", {
        type: "button",
        textContent: "Defaults",
        onclick: () => {
          THEME.forEach(({ key, initial }) => { inputs[key].value = initial; });
          applyTheme(current());
        },
      }),
      el("button", { type: "button", textContent: "Cancel", onclick: () => dialog.close("") }),
      el("button", { type: "button", textContent: "Save", onclick: () => dialog.close("save") }),
    ),
  );

  const saved = (await openWindow(dialog, signal)) === "save";
  if (saved) {
    state.theme = current();
    save();
  }
  applyTheme(); // bez spremanja se vraćaju stare boje
  return saved;
}

// --- Potpis ---------------------------------------------------------------------

// Najmanja duljina poteza u pikselima, da točka ne prođe kao potpis.
const MIN_INK = 120;

// Vraća true ako je korisnik potpisao.
export async function openSignature(signal) {
  const canvas = el("canvas", { width: 420, height: 160 });
  const pen = canvas.getContext("2d");
  pen.lineWidth = 2.5;
  pen.lineCap = "round";
  pen.strokeStyle = "#14148c";

  let ink = 0;
  let last = null;
  const dialog = el("dialog", { className: "win" });
  const sign = el("button", {
    type: "button", textContent: "Sign", disabled: true, onclick: () => dialog.close("signed"),
  });

  // Položaj miša ili prsta u koordinatama platna (platno na mobitelu može biti smanjeno).
  const point = (event) => {
    const box = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - box.left) * (canvas.width / box.width),
      y: (event.clientY - box.top) * (canvas.height / box.height),
    };
  };
  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    last = point(event);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!last) return;
    const next = point(event);
    pen.beginPath();
    pen.moveTo(last.x, last.y);
    pen.lineTo(next.x, next.y);
    pen.stroke();
    ink += Math.hypot(next.x - last.x, next.y - last.y);
    last = next;
    sign.disabled = ink < MIN_INK;
  });
  for (const type of ["pointerup", "pointercancel"]) {
    canvas.addEventListener(type, () => { last = null; });
  }

  dialog.append(
    el("h2", { textContent: "Form 404-B: Consent to Destroy Everything" }),
    el("p", { textContent: "I, the undersigned, know what rm -rf /* does and I am doing it anyway." }),
    canvas,
    el("p", { className: "dim", textContent: "Sign above with your mouse or finger. The signature is not saved or sent anywhere." }),
    el("div", { className: "win-buttons" },
      el("button", {
        type: "button",
        textContent: "Clear",
        onclick: () => {
          pen.clearRect(0, 0, canvas.width, canvas.height);
          ink = 0;
          sign.disabled = true;
        },
      }),
      el("button", { type: "button", textContent: "I got scared", onclick: () => dialog.close("") }),
      sign,
    ),
  );
  return (await openWindow(dialog, signal)) === "signed";
}
