// ---------------------------------------------------------------------------
// animations.js — naredbe `tree` i `donut`.
// Obje crtaju u jedan redak ispisa (više redaka teksta) i prekidaju se s Ctrl+C.
// ---------------------------------------------------------------------------

import { term } from "./terminal.js";

// Redak ispisa za animaciju. Čitači ekrana ga preskaču (mijenja se stalno).
function canvasLine(cls) {
  const div = term.line("", cls);
  div.setAttribute("aria-hidden", "true");
  return div;
}

// --- tree: drvo koje raste jednu minutu ------------------------------------------

const TREE = { width: 45, height: 20, ms: 60000 };

// Složi sve znakove drva unaprijed: [{ x, y, ch, cls, t }], t = trenutak rasta.
// Svako drvo je drukčije jer grane skreću nasumično.
function planTree() {
  const cells = [];
  const put = (x, y, ch, cls, t) => {
    if (x >= 0 && x < TREE.width && y >= 0 && y < TREE.height - 1) cells.push({ x, y, ch, cls, t });
  };

  const leaves = (cx, cy, t) => {
    for (let dy = -2; dy <= 1; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const distance = Math.abs(dx) / 4 + Math.abs(dy) / 2;
        if (distance > 1.2 || Math.random() < 0.3) continue;
        put(cx + dx, cy + dy, "&%*@"[Math.floor(Math.random() * 4)], "ok", t + 2 + distance * 6 + Math.random() * 4);
      }
    }
  };

  const branch = (x, y, lean, length, t) => {
    for (let i = 0; i < length; i++) {
      const step = Math.random() < 0.75 ? lean : 0;
      x += step;
      y -= lean === 0 || Math.random() < 0.7 ? 1 : 0;
      put(x, y, step < 0 ? "\\" : step > 0 ? "/" : "|", "warn", t++);
      if (length > 4 && i > 1 && Math.random() < 0.35) {
        branch(x, y, lean === 0 ? (Math.random() < 0.5 ? -1 : 1) : -lean, length - 3, t);
      }
    }
    leaves(x, y, t);
  };

  const middle = Math.floor(TREE.width / 2);
  const ground = TREE.height - 2;
  for (let i = 0; i < 6; i++) {
    put(middle, ground - i, "|", "warn", i);
    if (i < 4) put(middle + 1, ground - i, "|", "warn", i);
  }
  const top = ground - 5;
  branch(middle, top, -1, 7, 6);
  branch(middle, top, 1, 7, 7);
  branch(middle, top, 0, 8, 6);
  return cells.sort((a, b) => a.t - b.t);
}

function drawTree(div, cells) {
  const grid = Array.from({ length: TREE.height }, () => Array(TREE.width).fill(null));
  for (const c of cells) {
    // Lišće ne prekriva grane.
    if (c.cls === "ok" && grid[c.y][c.x]?.cls === "warn") continue;
    grid[c.y][c.x] = c;
  }
  grid[TREE.height - 1] = Array(TREE.width).fill({ ch: "~", cls: "dim" });

  // Susjedni znakovi iste boje idu u isti <span>.
  div.replaceChildren();
  let span = null;
  let spanCls = null;
  const add = (ch, cls) => {
    if (cls !== spanCls) {
      span = document.createElement("span");
      span.className = cls;
      spanCls = cls;
      div.append(span);
    }
    span.textContent += ch;
  };
  for (const row of grid) {
    for (const cell of row) add(cell?.ch ?? " ", cell?.cls ?? "");
    add("\n", "");
  }
}

export async function runTree(signal) {
  const cells = planTree();
  const div = canvasLine("art");
  drawTree(div, []);
  term.scroll();

  const start = performance.now();
  let shown = 0;
  while (shown < cells.length) {
    await term.sleep(100, signal);
    if (signal.aborted) return;
    const progress = Math.min((performance.now() - start) / TREE.ms, 1);
    const count = Math.floor(progress * cells.length);
    if (count === shown) continue;
    shown = count;
    drawTree(div, cells.slice(0, shown));
  }
  term.line("It took a whole minute. You could have planted a real one.", "dim");
}

// --- donut: rotirajuća krafna ------------------------------------------------------
// Prema: Andy Sloane, https://www.a1k0n.net/2011/07/20/donut-math.html
// Krug polumjera R1 okreće se oko osi na udaljenosti R2 i tako tvori torus.
// Svaka točka se rotira za kutove A i B, projicira na ekran i dobije znak
// prema tome koliko je okrenuta svjetlu.

const DONUT = { width: 64, height: 22, R1: 1, R2: 2, distance: 5 };
const SHADES = ".,-~:;=!*#$@";

function donutFrame(A, B) {
  const { width, height, R1, R2, distance } = DONUT;
  const chars = Array(width * height).fill(" ");
  const depth = Array(width * height).fill(0); // 1/z najbliže točke
  const [sinA, cosA, sinB, cosB] = [Math.sin(A), Math.cos(A), Math.sin(B), Math.cos(B)];

  for (let theta = 0; theta < 2 * Math.PI; theta += 0.07) {
    const [sinT, cosT] = [Math.sin(theta), Math.cos(theta)];
    const circleX = R2 + R1 * cosT;
    const circleY = R1 * sinT;

    for (let phi = 0; phi < 2 * Math.PI; phi += 0.02) {
      const [sinP, cosP] = [Math.sin(phi), Math.cos(phi)];
      const x = circleX * (cosB * cosP + sinA * sinB * sinP) - circleY * cosA * sinB;
      const y = circleX * (sinB * cosP - sinA * cosB * sinP) + circleY * cosA * cosB;
      const invZ = 1 / (distance + cosA * circleX * sinP + circleY * sinA);

      // Znak je otprilike dvostruko viši nego širi, pa je skala po y upola manja.
      const col = Math.floor(width / 2 + 30 * invZ * x);
      const row = Math.floor(height / 2 - 15 * invZ * y);
      if (col < 0 || col >= width || row < 0 || row >= height) continue;

      const i = row * width + col;
      if (invZ <= depth[i]) continue;
      depth[i] = invZ;
      const light = cosP * cosT * sinB - cosA * cosT * sinP - sinA * sinT
        + cosB * (cosA * sinT - cosT * sinA * sinP);
      chars[i] = SHADES[Math.max(0, Math.floor(light * 8))];
    }
  }

  const rows = [];
  for (let r = 0; r < height; r++) rows.push(chars.slice(r * width, (r + 1) * width).join(""));
  return rows.join("\n");
}

export async function runDonut(signal) {
  const div = canvasLine("art warn");
  let A = 1;
  let B = 1;
  div.textContent = donutFrame(A, B);
  term.line("(Ctrl+C when you are full)", "dim");
  term.scroll();
  while (!signal.aborted) {
    div.textContent = donutFrame(A, B);
    A += 0.07;
    B += 0.03;
    await term.sleep(40, signal);
  }
}
