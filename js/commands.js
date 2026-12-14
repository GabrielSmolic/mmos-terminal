// ---------------------------------------------------------------------------
// commands.js — sve naredbe terminala.
//
// Svaka naredba je zapis u tablici `commands`:
//   desc     kratki opis (za help i woman)
//   usage    kako se piše (za woman)
//   woman    dodatni redci za "woman" stranicu (neobavezno)
//   creates  true = naredba nešto kreira, pa traži "please" ispred
//   hidden   true = ne prikazuje se u help ni u Tab dopunjavanju
//   requires ime paketa koji mora biti instaliran (sudo mmos install <paket>)
//   run(ctx) izvršava naredbu; ctx = { args, signal }
//            signal = AbortSignal koji Ctrl+C "aktivira"
// ---------------------------------------------------------------------------

import { term } from "./terminal.js";
import {
  state, session, save, resetAll, HOME,
  normalize, getNode, parentOf, baseName,
} from "./state.js";
import { INTRO, FACTS, LINKS } from "./about.js";
import { dockerCommand } from "./docker.js";
import { runTree, runDonut } from "./animations.js";
import { openCustomize, openSignature } from "./windows.js";
import { openTypewriter } from "./typewriter.js";

const chance = (p) => Math.random() < p;
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Je li naredba trenutno dostupna (postoji, i paket joj je instaliran)?
export function isAvailable(name) {
  if (!Object.hasOwn(commands, name)) return false;
  const c = commands[name];
  return !c.requires || state.installed[c.requires];
}

// Vidljive naredbe za help i Tab.
export function visibleCommands() {
  return Object.keys(commands).filter((n) => isAvailable(n) && !commands[n].hidden);
}

// --- Pomoćne funkcije za datoteke ----------------------------------------------

// Kreiraj datoteku ili folder. Vrati "exists" ako već postoji, false ako ne uspije.
function createNode(cmdName, target, makeNode) {
  const abs = normalize(target, session.cwd);
  const name = baseName(abs);
  const parent = getNode(parentOf(abs));
  if (!name || !parent || parent.type !== "dir") {
    term.line(`${cmdName}: cannot create '${target}': No such file or directory`, "error");
    return false;
  }
  if (Object.hasOwn(parent.children, name)) return "exists";
  parent.children[name] = makeNode();
  save();
  return true;
}

async function spam(word, signal) {
  while (!signal.aborted) {
    term.line(word);
    term.scroll();
    await term.sleep(30, signal);
  }
}

// Lažna instalacija paketa, s "progress barom". Ctrl+C je prekida.
async function fakeInstall(pkg, signal) {
  const steps = [
    "Reading package lists... Done",
    "Building dependency tree... Done",
    `The following NEW packages will be installed: ${pkg}`,
    `Unpacking ${pkg} (1.0-mmos) ...`,
  ];
  for (const s of steps) {
    term.line(s);
    term.scroll();
    await term.sleep(350, signal);
    if (signal.aborted) return false;
  }
  for (let i = 0; i <= 20; i++) {
    const bar = `[${"#".repeat(i)}${".".repeat(20 - i)}] ${i * 5}%`;
    if (i === 0) term.line(bar).id = "progress";
    else document.getElementById("progress").textContent = bar;
    await term.sleep(80, signal);
    if (signal.aborted) {
      document.getElementById("progress")?.removeAttribute("id");
      return false;
    }
  }
  document.getElementById("progress")?.removeAttribute("id");
  term.line(`Setting up ${pkg} (1.0-mmos) ... Done`, "ok");
  return true;
}

// --- sudo mmos ----------------------------------------------------------------

async function sudoMmos(args, signal) {
  const rest = args.join(" ");

  if (!rest) {
    term.line("sudo mmos: what do you want?", "dim");
    return;
  }

  if (/^(update|upgrade)\b/.test(rest)) {
    session.updateAttempts++;
    if (session.updateAttempts < 3) {
      term.line("Why do you need to upgrade/update me?", "warn");
      return;
    }
    session.updateAttempts = 0;
    term.line("You dont respect me.", "error");
    term.scroll();
    await term.sleep(1500);
    await term.crash([
      "[ 1337.000000] mmos: feelings.ko: module crashed",
      "[ 1337.000001] Kernel panic - not syncing: user does not respect me",
      "[ 1337.000002] ---[ end Kernel panic ]---",
      "",
      "Connection to mmos closed by remote host.",
      "",
      "Rebooting...",
    ]);
    session.cwd = HOME;
    printBanner();
    return;
  }

  if (args[0] === "install") {
    const pkg = args[1];
    if (!pkg) {
      term.line("sudo mmos install: install what?", "dim");
      return;
    }
    if (pkg === "docker" || pkg === "typewriter") {
      if (state.installed[pkg]) {
        term.line(`${pkg} is already installed.`);
        return;
      }
      const ok = await fakeInstall(pkg, signal);
      if (!ok) {
        term.line("Installation interrupted.", "warn");
        return;
      }
      state.installed[pkg] = true;
      save();
      if (pkg === "docker") {
        term.line("Note: 3 containers started automatically. They were always there.", "dim");
      }
      return;
    }
    session.installFails++;
    if (session.installFails >= 3) {
      session.installFails = 0;
      term.line("Are you dumb or just plain stupid?", "error");
    } else {
      term.line(`${pkg}: Not available.`, "error");
    }
    return;
  }

  if (rest === "make me a sandwich") {
    term.line("Go make it yourself.", "ok");
    return;
  }

  if (rest === "shutdown" || rest.startsWith("shutdown ")) {
    term.line("I live in Azure. You can't turn off the cloud.", "warn");
    return;
  }

  if (/^chmod 777\b/.test(rest)) {
    term.line("Everyone can now read your diary.", "warn");
    return;
  }

  term.line(`sudo mmos: I don't know how to '${rest}'. Try 'help'.`, "error");
}

// --- rm -rf /* ------------------------------------------------------------------

// Deset pitanja, potpis, pa sve na početno stanje.
async function removeEverything(signal) {
  for (let i = 1; i <= 10; i++) {
    const answer = await term.ask(`rm: are you sure? (${i}/10) (yes/no)`);
    if (answer === null) return; // Ctrl+C
    if (!["yes", "y"].includes(answer.trim().toLowerCase())) {
      term.line("rm: good choice. Everything lives another day.", "dim");
      return;
    }
  }
  term.line("rm: fine. Sign here.", "warn");
  term.scroll();
  if (!(await openSignature(signal))) {
    term.line("rm: no signature, no destruction.", "dim");
    return;
  }
  term.line("Signature accepted. It was nice knowing you.", "error");
  await term.sleep(1500);
  await factoryReset();
}

async function factoryReset() {
  resetAll();
  location.reload();
  await new Promise(() => {}); // čekaj ponovno učitavanje, ne vraćaj prompt
}

// --- Početni ekran ------------------------------------------------------------

export function printBanner() {
  term.lines([
    `Welcome to MMOS ${session.env.version} LTS (GNU/Not-Linux 6.6.6-parody x86_64)`,
    "",
    " * Documentation:  help",
    " * Management:     sudo mmos",
    " * Support:        none, good luck",
    " * Author:         whoami",
    "",
    `Last login: ${new Date().toUTCString()} from 127.0.0.1`,
  ]);
}

// --- Tablica naredbi -------------------------------------------------------------

export const commands = {
  help: {
    desc: "list commands",
    run() {
      const names = visibleCommands();
      const width = Math.max(...names.map((n) => n.length)) + 2;
      term.line("MMOS shell, version 1.0-parody. Available commands:");
      term.line();
      names.forEach((n) => term.line(`  ${n.padEnd(width)}${commands[n].desc}`));
      term.line();
      term.line("  sudo mmos install <pkg>, update, shutdown, chmod 777, make me a sandwich");
      term.line();
      term.line("Psst: some commands need good manners.", "dim");
    },
  },

  woman: {
    desc: "show the manual for a command",
    usage: "woman <command>",
    woman: ["Like man, but she actually explains things."],
    run({ args }) {
      const name = args[0];
      if (!name) {
        term.line("What manual page do you want? She'll explain it anyway.", "dim");
        return;
      }
      if (!isAvailable(name)) {
        term.line(`No manual entry for ${name}. Not even she knows.`, "error");
        return;
      }
      const c = commands[name];
      const head = `${name.toUpperCase()}(1)`;
      term.lines([
        `${head}${"MMOS Woman's Manual".padStart(30)}${head.padStart(20)}`,
        "",
        "NAME",
        `       ${name} - ${c.desc ?? "classified"}`,
        "",
        "SYNOPSIS",
        `       ${c.usage ?? name}`,
        "",
        "DESCRIPTION",
        ...(c.woman ?? ["Does exactly what it says. Usually."]).map((l) => `       ${l}`),
        "",
        "NOTES",
        "       Unlike man pages, woman pages are always right.",
      ]);
    },
  },

  man: {
    hidden: true,
    run() {
      term.line("man: deprecated. Use 'woman'.", "error");
    },
  },

  clear: {
    desc: "clear the screen",
    run() {
      term.clear();
    },
  },

  history: {
    desc: "show previous commands",
    run() {
      session.history.forEach((c, i) => term.line(`${String(i + 1).padStart(5)}  ${c}`));
    },
  },

  echo: {
    desc: "print text (and its echo)",
    usage: "echo <text>",
    woman: ["Prints the text. Then the echo comes back, quieter and further away."],
    async run({ args, signal }) {
      const text = args.join(" ");
      term.line(text);
      if (!text) return;

      // Jeka: 4 ponavljanja svakih 0,5 s, svako manje, bljeđe i dalje udesno.
      for (let i = 1; i <= 4; i++) {
        await term.sleep(500, signal);
        if (signal.aborted) return;
        const div = term.line(text);
        div.style.fontSize = `${1 - i * 0.15}em`;
        div.style.opacity = `${1 - i * 0.2}`;
        div.style.paddingLeft = `${i * 2}ch`;
        term.scroll();
      }
    },
  },

  pwd: {
    desc: "print working directory",
    run() {
      term.line(session.cwd);
    },
  },

  ls: {
    desc: "list directory contents",
    usage: "ls [-a] [path]",
    woman: ["-a also shows hidden files (the ones starting with a dot)."],
    run({ args }) {
      const showAll = args.includes("-a");
      const target = args.find((a) => !a.startsWith("-")) ?? ".";
      const abs = normalize(target, session.cwd);
      const node = getNode(abs);
      if (!node) {
        term.line(`ls: cannot access '${target}': No such file or directory`, "error");
        return;
      }
      if (node.type === "file") {
        term.line(baseName(abs));
        return;
      }
      const names = Object.keys(node.children)
        .filter((n) => showAll || !n.startsWith("."))
        .sort((a, b) => a.localeCompare(b));
      if (names.length === 0) return;
      term.parts(names.flatMap((n) => [
        { text: n, cls: node.children[n].type === "dir" ? "dir" : "" },
        { text: "  " },
      ]));
    },
  },

  cd: {
    hidden: true,
    run() {
      term.line("cd: too mainstream. Use 'in' and 'out'.", "error");
    },
  },

  in: {
    desc: "go into a directory (but never out)",
    usage: "in <directory>",
    woman: ["Works like cd, but only forward. There is no way back. Use 'out' for that."],
    run({ args }) {
      const target = args[0];
      if (!target) {
        term.line("in: in where?", "dim");
        return;
      }
      if (target.startsWith("/") || target.split("/").includes("..")) {
        term.line("in: you can only go in. Try 'out'.", "error");
        return;
      }
      const abs = normalize(target, session.cwd);
      const node = getNode(abs);
      if (!node) {
        term.line(`in: ${target}: No such directory`, "error");
      } else if (node.type !== "dir") {
        term.line(`in: ${target}: That's a file. You can't go into a file.`, "error");
      } else if (abs === "/root" || abs.startsWith("/root/")) {
        term.line("in: /root: Permission denied (not even with please)", "error");
      } else {
        session.cwd = abs;
      }
    },
  },

  out: {
    desc: "go out of a directory (but never in)",
    usage: "out",
    woman: ["Works like 'cd ..', but only backwards. Use 'in' to go forward."],
    run({ args }) {
      if (args.length) {
        term.line("out: you can only go out. Try 'in'.", "error");
        return;
      }
      if (session.cwd === "/") {
        term.line("out: you are already as out as it gets.", "dim");
        return;
      }
      session.cwd = parentOf(session.cwd);
    },
  },

  dog: {
    desc: "print a file (like cat, but a good boy)",
    usage: "dog <file>",
    run({ args }) {
      const target = args[0];
      if (!target) {
        term.line("dog: woof? (which file?)", "dim");
        return;
      }
      const node = getNode(normalize(target, session.cwd));
      if (!node) term.line(`dog: ${target}: No such file. Nothing to fetch.`, "error");
      else if (node.type === "dir") term.line(`dog: ${target}: Is a directory. Dogs don't do directories.`, "error");
      else if (node.content) term.lines(node.content.split("\n"));
    },
  },

  cat: {
    hidden: true,
    run() {
      term.line("cat: no cats allowed. Try 'dog'.", "error");
    },
  },

  mkdir: {
    desc: "create a directory",
    usage: "please mkdir <name>",
    creates: true,
    run({ args }) {
      if (!args[0]) {
        term.line("mkdir: missing operand", "error");
        return;
      }
      for (const t of args) {
        if (createNode("mkdir", t, () => ({ type: "dir", children: {} })) === "exists") {
          term.line(`mkdir: cannot create directory '${t}': File exists`, "error");
        }
      }
    },
  },

  touch: {
    desc: "create an empty file",
    usage: "please touch <name>",
    creates: true,
    run({ args }) {
      if (!args[0]) {
        term.line("touch: missing file operand", "error");
        return;
      }
      for (const t of args) createNode("touch", t, () => ({ type: "file", content: "" }));
    },
  },

  rm: {
    desc: "remove files (it will make sure you are sure)",
    usage: "rm [-r] <path>",
    woman: ["Asks if you are sure. Then maybe asks again. -r removes directories."],
    async run({ args, signal }) {
      const flags = args.filter((a) => a.startsWith("-")).join("");
      const targets = args.filter((a) => !a.startsWith("-"));
      if (targets.length === 0) {
        term.line("rm: missing operand", "error");
        return;
      }
      if (targets.some((t) => ["/", "/*"].includes(normalize(t, session.cwd)))) {
        if (flags.includes("r")) return removeEverything(signal);
        term.line("rm: cannot remove '/': Is a directory. A big one.", "error");
        return;
      }
      for (const t of targets) {
        const abs = normalize(t, session.cwd);
        const node = getNode(abs);
        if (!node) {
          term.line(`rm: cannot remove '${t}': No such file or directory`, "error");
          continue;
        }
        if (node.type === "dir" && !flags.includes("r")) {
          term.line(`rm: cannot remove '${t}': Is a directory`, "error");
          continue;
        }

        // Pitaj. Na "yes" postoji 40% šanse da pita opet.
        let question = `rm: are you sure you want to remove '${t}'? (yes/no)`;
        let removed = false;
        for (;;) {
          const answer = await term.ask(question);
          if (answer === null) return; // Ctrl+C
          if (!["yes", "y"].includes(answer.trim().toLowerCase())) break;
          if (!chance(0.4)) {
            removed = true;
            break;
          }
          question = pick([
            "rm: are you REALLY sure? (yes/no)",
            "rm: like, 100% sure? (yes/no)",
            "rm: no regrets? (yes/no)",
            "rm: what would your mother say? (yes/no)",
          ]);
        }
        if (!removed) {
          term.line(`rm: okay, '${t}' lives another day.`, "dim");
          continue;
        }
        delete getNode(parentOf(abs)).children[baseName(abs)];
        save();
        // Obrisali smo folder u kojem stojimo: izađi van.
        if (session.cwd === abs || session.cwd.startsWith(abs + "/")) session.cwd = parentOf(abs);
      }
    },
  },

  yes: {
    desc: "print 'no' forever (Ctrl+C to stop)",
    run({ signal }) {
      return spam("no", signal);
    },
  },

  no: {
    desc: "print 'yes' forever (Ctrl+C to stop)",
    run({ signal }) {
      return spam("yes", signal);
    },
  },

  sudo: {
    desc: "do things as MMOS",
    usage: "sudo mmos <command>",
    woman: [
      "This is not your regular sudo. It only talks to MMOS.",
      "Try: install, update, shutdown, chmod 777, make me a sandwich.",
    ],
    run({ args, signal }) {
      if (args[0] !== "mmos") {
        term.line("sudo: this is MMOS. Usage: sudo mmos <command>", "error");
        return;
      }
      return sudoMmos(args.slice(1), signal);
    },
  },

  make: {
    hidden: true,
    run({ args }) {
      if (args.join(" ") === "me a sandwich") term.line("Make it yourself.", "error");
      else term.line("make: *** No targets specified and no makefile found.  Stop.", "error");
    },
  },

  docker: {
    desc: "manage containers (you can't)",
    usage: "docker ps | start | stop | inspect <container>",
    requires: "docker",
    run({ args }) {
      return dockerCommand(args);
    },
  },

  typewriter: {
    desc: "write like it's 1950",
    usage: "typewriter [file]",
    woman: [
      "A text editor with the sound of a typewriter. Turn your volume up.",
      "Press ESC, then type 'save' to save and exit, or 'no' to exit without saving.",
    ],
    requires: "typewriter",
    async run({ args, signal }) {
      const { saved, error } = await openTypewriter(args[0], signal);
      if (error) term.line(`typewriter: ${args[0]}: ${error}`, "error");
      else if (saved) term.line(`typewriter: saved ${saved}`, "ok");
      else term.line("typewriter: page crumpled and thrown away.", "dim");
    },
  },

  tree: {
    desc: "grow a tree (takes a minute)",
    woman: ["Not a list of directories. An actual tree. Ctrl+C stops it from growing."],
    run({ signal }) {
      return runTree(signal);
    },
  },

  donut: {
    desc: "a spinning donut (Ctrl+C to stop)",
    woman: ["Based on donut math by Andy Sloane (a1k0n.net)."],
    run({ signal }) {
      return runDonut(signal);
    },
  },

  customize: {
    desc: "change the colors of the terminal",
    async run({ signal }) {
      const saved = await openCustomize(signal);
      if (saved) term.line("customize: looking good.", "ok");
      else term.line("customize: nothing changed.", "dim");
    },
  },

  whoami: {
    desc: "who are you? (and who made this?)",
    woman: ["Tells you who you are, then changes the subject to the author."],
    run() {
      const width = Math.max(...[...FACTS, ...LINKS].map(([name]) => name.length)) + 3;
      const label = (name) => `  ${`${name}:`.padEnd(width)}`;
      term.lines([INTRO, ""]);
      for (const [name, value] of FACTS) term.line(label(name) + value);
      term.line();
      for (const [name, url] of LINKS) term.parts([{ text: label(name) }, { text: url, href: url }]);
      term.line();
      term.line("Psst: there is more in ~/about_me.txt", "dim");
    },
  },

  whereami: {
    desc: "where is this terminal running?",
    run() {
      if (session.env.location === "azure") {
        term.line("Somewhere in Azure. On someone else's computer.");
      } else {
        term.line("On your own computer, professor.");
      }
      term.line("(Same image, different place. That's Docker for you.)", "dim");
    },
  },

  uname: {
    desc: "print system information",
    usage: "uname [-a]",
    run({ args }) {
      if (args.includes("-a")) {
        term.line(`MMOS mmos ${session.env.version}-parody #1 SMP PREEMPT x86_64 GNU/Not-Linux (nginx:alpine)`);
      } else {
        term.line("MMOS");
      }
    },
  },

  restart: {
    desc: "restart -all: reset everything to factory settings",
    usage: "restart -all",
    async run({ args }) {
      if (args[0] !== "-all") {
        term.line("restart: half measures are not supported. Use 'restart -all'.", "error");
        return;
      }
      term.line("Restarting everything...", "warn");
      await term.sleep(800);
      await factoryReset();
    },
  },
};
