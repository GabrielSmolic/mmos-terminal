// ---------------------------------------------------------------------------
// docker.js — parodija Dockera. Kontejneri su studiji na FIDIT-u, a
// `docker inspect` ispisuje njihove predmete. Podaci su u data/fidit.json
// (izvor: službeni izvedbeni planovi FIDIT-a 2026/2027, vidi README).
// ---------------------------------------------------------------------------

import { term } from "./terminal.js";

let data = null;

async function loadData() {
  if (!data) {
    const response = await fetch("data/fidit.json");
    if (!response.ok) throw new Error(`cannot load data/fidit.json (HTTP ${response.status})`);
    data = await response.json();
  }
  return data;
}

// Tablica poravnata po stupcima, kao pravi `docker ps`.
function printTable(header, rows) {
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)) + 3);
  const fmt = (row) => row.map((cell, i) => (i < row.length - 1 ? cell.padEnd(widths[i]) : cell)).join("");
  term.line(fmt(header));
  rows.forEach((r) => term.line(fmt(r)));
}

// Kontejner po imenu ili po početku ID-a (docker inspect a1b2).
function findContainer(containers, key) {
  const byName = containers.find((c) => c.name === key);
  if (byName) return byName;
  const byId = containers.filter((c) => key.length >= 2 && c.id.startsWith(key));
  return byId.length === 1 ? byId[0] : null;
}

export async function dockerCommand(args) {
  const { containers } = await loadData();
  const sub = args[0];

  switch (sub) {
    case "ps":
      printTable(
        ["CONTAINER ID", "IMAGE", "COMMAND", "CREATED", "STATUS", "NAMES"],
        containers.map((c) => [c.id, c.image, `"${c.command}"`, c.created, c.status, c.name]),
      );
      break;

    case "start":
      term.line("You already have containers active, you dont need more of them.", "warn");
      break;

    case "stop":
      term.line("No, I am not stoping this container.", "error");
      break;

    case "inspect": {
      const key = args[1];
      if (!key) {
        term.line('"docker inspect" requires at least 1 argument.', "error");
        break;
      }
      const c = findContainer(containers, key);
      if (!c) {
        term.line(`Error: No such object: ${key}`, "error");
        break;
      }
      // Ispis kao pravi `docker inspect`: JSON polje s jednim objektom.
      const inspect = [{ Id: c.longId, Name: `/${c.name}`, Image: c.image, ...c.inspect }];
      term.lines(JSON.stringify(inspect, null, 4).split("\n"));
      break;
    }

    case undefined:
      term.lines([
        "Usage:  docker COMMAND",
        "",
        "Commands:",
        "  ps        List containers",
        "  start     Start containers",
        "  stop      Stop containers",
        "  inspect   Show details of a container",
      ]);
      break;

    default:
      term.line(`docker ${sub}: this command is still waiting for accreditation. Try again next academic year.`, "error");
  }
}
