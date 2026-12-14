// ---------------------------------------------------------------------------
// main.js — spaja terminal (terminal.js) i naredbe (commands.js):
// čita upisanu naredbu, primjenjuje pravilo "please" i poziva naredbu.
// ---------------------------------------------------------------------------

import { term } from "./terminal.js";
import { session, displayPath } from "./state.js";
import { applyTheme } from "./windows.js";
import { commands, isAvailable, visibleCommands, printBanner } from "./commands.js";

// Šansa da "please" naredba dobije odgovor "no." (između 5 i 10%).
const PLEASE_REFUSAL = 0.075;

let historyIndex = 0;

function updatePrompt() {
  term.setPrompt([
    { text: "guest@mmos", cls: "p-user" },
    { text: ":" },
    { text: displayPath(session.cwd), cls: "p-path" },
    { text: "$ " },
  ]);
}

// Bojanje unosa dok se tipka: postojeća naredba je zelena.
// "please <naredba>" i "sudo mmos" se također boje.
function highlight(text) {
  const parts = [];
  const tokens = text.split(/(\s+)/); // čuva razmake kao zasebne dijelove
  let wordIndex = 0;
  let prev = "";
  for (const tok of tokens) {
    if (!tok) continue;
    if (/^\s+$/.test(tok)) {
      parts.push({ text: tok });
      continue;
    }
    const isCommand = (wordIndex === 0 || prev === "please") && (tok === "please" || isAvailable(tok));
    const isMmos = prev === "sudo" && wordIndex === 1 && tok === "mmos";
    parts.push({ text: tok, cls: isCommand || isMmos ? "hl-cmd" : "" });
    prev = tok;
    wordIndex++;
  }
  return parts;
}

async function execute(line, signal) {
  const text = line.trim();
  if (!text) return;

  session.history.push(text);
  historyIndex = session.history.length;

  // "no." iz prethodne please naredbe: ignoriraj i ovu.
  if (session.skipNext) {
    session.skipNext = false;
    term.line("(still ignoring you)", "dim");
    return;
  }

  const tokens = text.split(/\s+/);
  let please = false;
  if (tokens[0] === "please") {
    please = true;
    tokens.shift();
    if (tokens.length === 0) {
      term.line("please what?", "dim");
      return;
    }
  }

  const [name, ...args] = tokens;
  if (!isAvailable(name)) {
    if (Object.hasOwn(commands, name)) { // postoji, ali paket nije instaliran
      term.line(`${name}: command not found. Try 'sudo mmos install ${name}'.`, "error");
    } else {
      term.line(`${name}: command not found`, "error");
    }
    return;
  }
  const command = commands[name];

  if (please) {
    if (Math.random() < PLEASE_REFUSAL) {
      term.line("no.", "error");
      session.skipNext = true;
      return;
    }
    if (!command.creates) term.line("No need to beg for that.", "dim");
  } else if (command.creates) {
    term.line(`${name}: Permission denied. Did you forget the magic word?`, "error");
    return;
  }

  await command.run({ args, signal });
}

// Tab: dopuni ime naredbe; ako ih ima više, ispiši ih.
function complete(value) {
  const typed = value.trimStart();
  if (typed.includes(" ")) return null;
  const matches = visibleCommands().filter((n) => n.startsWith(typed));
  if (matches.length === 1) return `${matches[0]} `;
  if (matches.length > 1 && typed) {
    term.line(matches.join("  "), "dim");
    term.scroll();
  }
  return null;
}

// ↑/↓: listanje povijesti naredbi.
function browseHistory(direction) {
  const h = session.history;
  historyIndex = Math.min(Math.max(historyIndex + direction, 0), h.length);
  return h[historyIndex] ?? "";
}

// env.json piše Docker pri pokretanju kontejnera (lokacija i verzija slike).
// Ako ga nema, ostaju zadane vrijednosti (location: local, version: dev).
async function loadEnv() {
  try {
    const response = await fetch("env.json", { cache: "no-store" });
    if (response.ok) Object.assign(session.env, await response.json());
  } catch {
    // nema env.json: zadane vrijednosti
  }
}

async function start() {
  applyTheme();
  await loadEnv();
  term.setHighlighter(highlight);
  term.onCommand(async (line, signal) => {
    await execute(line, signal);
    updatePrompt();
  });
  term.onTab(complete);
  term.onHistory(browseHistory);
  printBanner();
  updatePrompt();
}

start();
