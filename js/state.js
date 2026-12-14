// ---------------------------------------------------------------------------
// state.js — lažni datotečni sustav i stanje terminala.
//
// Trajno stanje (stablo foldera, instalirani paketi, boje) sprema se u localStorage
// browsera, pa preživi ponovno učitavanje stranice. `restart -all` ga briše i
// terminal se vraća na stanje "kao tek skinut".
// ---------------------------------------------------------------------------

import { ABOUT_ME } from "./about.js";

const STORAGE_KEY = "mmos-state-v1";
export const HOME = "/home/guest";

// Čvor stabla je ili folder { type: "dir", children: {...} } ili datoteka
// { type: "file", content: "..." }.
const dir = (children = {}) => ({ type: "dir", children });
const file = (content = "") => ({ type: "file", content });

// Stablo kao u pravom Linuxu, s par šaljivih datoteka.
function initialTree() {
  return dir({
    bin: dir(),
    boot: dir({ "vmlinuz-mmos": file("Binary garbage. Not even a dog can read this.") }),
    dev: dir({ null: file(""), coffee: file("[device busy: brewing]") }),
    etc: dir({
      hostname: file("mmos"),
      motd: file("Message of the day: have you tried turning it off and on again?"),
      passwd: file("root:x:0:0:the boss:/root:/bin/mmosh\nguest:x:1000:1000:just a guest:/home/guest:/bin/mmosh"),
    }),
    home: dir({
      guest: dir({
        "readme.txt": file(
          "Welcome to MMOS.\n" +
          "This is not Linux. It only looks like it.\n" +
          "Type 'help' if you are lost. Type 'woman <command>' if you are really lost."
        ),
        "about_me.txt": file(ABOUT_ME.join("\n")),
        ".secret": file("There are no secrets here. Only bugs."),
        Documents: dir({
          "thesis_final_FINAL_v3.txt": file("Chapter 1: Introduction\n\nTODO"),
        }),
        Downloads: dir(),
      }),
    }),
    lib: dir(),
    media: dir(),
    mnt: dir(),
    opt: dir(),
    proc: dir(),
    root: dir({ "do_not_open.txt": file("Told you.") }),
    run: dir(),
    sbin: dir(),
    srv: dir(),
    sys: dir(),
    tmp: dir(),
    usr: dir({ bin: dir(), lib: dir(), share: dir() }),
    var: dir({
      log: dir({ syslog: file("Dec 11 00:00:01 mmos kernel: everything is fine.\nDec 11 00:00:02 mmos kernel: (it is not)") }),
    }),
  });
}

function freshState() {
  return { root: initialTree(), installed: { docker: false, typewriter: false }, theme: {} };
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && saved.root && saved.installed) return saved;
  } catch {
    // pokvaren ili nedostupan localStorage: krećemo ispočetka
  }
  return freshState();
}

// Trajno stanje (sprema se).
export const state = load();

// Stanje sesije (ne sprema se): gdje smo, brojači šala, povijest naredbi.
export const session = {
  cwd: HOME,
  history: [],
  updateAttempts: 0,   // sudo mmos update && upgrade
  installFails: 0,     // sudo mmos install <nepostojeći paket>
  skipNext: false,     // "no." iz please: ignoriraj i sljedeću naredbu
  env: { location: "local", version: "dev" },  // iz env.json (vidi main.js)
};

export function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // localStorage nedostupan (npr. privatni način): terminal radi, samo ne pamti
  }
}

export function resetAll() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ništa za obrisati
  }
}

// --- Putanje ------------------------------------------------------------------

// Pretvori putanju (apsolutnu ili relativnu na cwd) u čistu apsolutnu: "/a/b".
export function normalize(path, cwd) {
  const full = path.startsWith("/") ? path : `${cwd}/${path}`;
  const stack = [];
  for (const part of full.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  return "/" + stack.join("/");
}

// Vrati čvor na apsolutnoj putanji ili null ako ne postoji.
export function getNode(absPath) {
  let node = state.root;
  for (const part of absPath.split("/").filter(Boolean)) {
    if (node.type !== "dir" || !Object.hasOwn(node.children, part)) return null;
    node = node.children[part];
  }
  return node;
}

// Zapiši tekst u datoteku (napravi je ako ne postoji). Folder mora postojati.
export function writeFile(absPath, content) {
  getNode(parentOf(absPath)).children[baseName(absPath)] = file(content);
  save();
}

export function parentOf(absPath) {
  const i = absPath.lastIndexOf("/");
  return i <= 0 ? "/" : absPath.slice(0, i);
}

export function baseName(absPath) {
  return absPath.slice(absPath.lastIndexOf("/") + 1);
}

// Za prompt: /home/guest -> ~, /home/guest/Documents -> ~/Documents
export function displayPath(absPath) {
  if (absPath === HOME) return "~";
  if (absPath.startsWith(HOME + "/")) return "~" + absPath.slice(HOME.length);
  return absPath;
}
