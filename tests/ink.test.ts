import { test } from "node:test";
import assert from "node:assert/strict";
import { InkGrid, equationToGrid, gridSize } from "../src/lib/ink/sim.ts";
import { cellColor } from "../src/lib/ink/render.ts";
import { PIGMENTS, pigmentById } from "../src/lib/ink/pigments.ts";
import { emptyStampGrid, hitStamp, jetHead, newStamp, stampsToGrid, type Stamp } from "../src/lib/ink/stamps.ts";

const yellow = pigmentById("amarelo");
const blue = pigmentById("azul");
const red = pigmentById("vermelho");
const green = pigmentById("verde");

function centerOfMass(grid: InkGrid): { x: number; y: number; m: number } {
  let m = 0;
  let x = 0;
  let y = 0;
  for (let j = 0; j < grid.ny; j++) {
    for (let i = 0; i < grid.nx; i++) {
      const k = j * grid.nx + i;
      const c = grid.r[k]! + grid.g[k]! + grid.b[k]!;
      m += c;
      x += c * i;
      y += c * j;
    }
  }
  return { x: x / m, y: y / m, m };
}

function uniformField(grid: InkGrid, u: number, v: number) {
  const n = grid.nx * grid.ny;
  const sg = emptyStampGrid(n);
  sg.u.fill(u);
  sg.v.fill(v);
  grid.setField(null, null, sg, 1, 1);
}

function run(grid: InkGrid, seconds: number, diffusion = 0, fade = 0) {
  const dt = 1 / 60;
  for (let t = 0; t < seconds - 1e-9; t += dt) grid.step(dt, diffusion, fade);
}

test("gridSize: no máximo ~60 mil células e células de 2,5 px ou mais", () => {
  const big = gridSize(1600, 1000);
  assert.ok(big.nx * big.ny <= 61000, `${big.nx}×${big.ny}`);
  const small = gridSize(360, 300);
  assert.equal(small.nx, Math.round(360 / 2.5));
  assert.equal(small.ny, Math.round(300 / 2.5));
});

test("sem campo, a tinta fica parada", () => {
  const grid = new InkGrid(40, 30);
  grid.deposit(20, 15, 3, yellow.absorb, 1);
  const before = centerOfMass(grid);
  uniformField(grid, 0, 0);
  run(grid, 1);
  const after = centerOfMass(grid);
  assert.ok(Math.abs(after.m - before.m) < 1e-3);
  assert.ok(Math.abs(after.x - before.x) < 1e-6);
});

test("campo uniforme leva a tinta junto (2 células por segundo)", () => {
  const grid = new InkGrid(64, 48);
  grid.deposit(20, 24, 3, blue.absorb, 1);
  const before = centerOfMass(grid);
  uniformField(grid, 2, 0);
  run(grid, 1);
  const after = centerOfMass(grid);
  assert.ok(Math.abs(after.x - before.x - 2) < 0.25, `andou ${after.x - before.x}`);
  assert.ok(Math.abs(after.y - before.y) < 0.05);
  assert.ok(Math.abs(after.m - before.m) / before.m < 0.02, "a tinta não some no meio do tanque");
});

test("tinta que sai do tanque some (fora é água limpa)", () => {
  const grid = new InkGrid(30, 20);
  grid.deposit(26, 10, 2, red.absorb, 1);
  const before = grid.total();
  uniformField(grid, 10, 0);
  run(grid, 2);
  assert.ok(grid.total() < before * 0.05);
});

test("redemoinho gira a tinta sem perder quase nada", () => {
  const W = 300;
  const H = 300;
  const { nx, ny } = gridSize(W, H);
  const grid = new InkGrid(nx, ny);
  const sg = emptyStampGrid(nx * ny);
  stampsToGrid([newStamp("redemoinho", 0.5, 0.5, 1, "amarelo")], W, H, nx, ny, "tinta", sg);
  grid.setField(null, null, sg, W / nx, H / ny);
  // Mancha à direita do centro: no sentido anti-horário ela sobe (y diminui).
  grid.deposit(nx * 0.66, ny * 0.5, 4, yellow.absorb, 1);
  const before = centerOfMass(grid);
  run(grid, 0.5);
  const after = centerOfMass(grid);
  assert.ok(after.y < before.y - 2, `subiu de ${before.y} para ${after.y}`);
  assert.ok(Math.abs(after.m - before.m) / before.m < 0.1);
});

test("ralo engole a tinta", () => {
  const W = 300;
  const H = 300;
  const { nx, ny } = gridSize(W, H);
  const grid = new InkGrid(nx, ny);
  const sg = emptyStampGrid(nx * ny);
  stampsToGrid([newStamp("ralo", 0.5, 0.5, 1, "amarelo")], W, H, nx, ny, "tinta", sg);
  grid.setField(null, null, sg, W / nx, H / ny);
  grid.deposit(nx * 0.6, ny * 0.5, 6, blue.absorb, 1);
  const before = grid.total();
  run(grid, 6);
  assert.ok(grid.total() < before * 0.4, `sobrou ${grid.total() / before}`);
});

test("fonte solta a cor dela", () => {
  const W = 300;
  const H = 300;
  const { nx, ny } = gridSize(W, H);
  const grid = new InkGrid(nx, ny);
  const sg = emptyStampGrid(nx * ny);
  stampsToGrid([newStamp("fonte", 0.5, 0.5, 1, "amarelo")], W, H, nx, ny, "tinta", sg);
  grid.setField(null, null, sg, W / nx, H / ny);
  run(grid, 2);
  const k = Math.floor(ny / 2) * nx + Math.floor(nx / 2);
  assert.ok(grid.b[k]! > yellow.absorb[2] * 0.8, "amarelo absorve azul");
  assert.ok(grid.r[k]! < 0.05, "amarelo não absorve vermelho");
  // e a cor sai para fora da fonte
  const out = Math.floor(ny / 2) * nx + Math.floor(nx * 0.62);
  assert.ok(grid.b[out]! > 0.2, `chegou ${grid.b[out]} a 12% de distância`);
});

test("fonte colorida pinga: entre um pingo e outro solta água limpa", () => {
  const W = 300;
  const H = 300;
  const { nx, ny } = gridSize(W, H);
  const grid = new InkGrid(nx, ny);
  const sg = emptyStampGrid(nx * ny);
  stampsToGrid([newStamp("fonte", 0.5, 0.5, 1, "vermelho")], W, H, nx, ny, "tinta", sg);
  grid.setField(null, null, sg, W / nx, H / ny);
  for (let i = 0; i < 30; i++) grid.step(1 / 60, 0, 0, false);
  assert.equal(grid.total(), 0);
  for (let i = 0; i < 30; i++) grid.step(1 / 60, 0, 0, true);
  const k = Math.floor(ny / 2) * nx + Math.floor(nx / 2);
  const colored = grid.g[k]!;
  assert.ok(colored > 0.5, "o pingo pinta o miolo");
  for (let i = 0; i < 30; i++) grid.step(1 / 60, 0, 0, false);
  assert.ok(grid.g[k]! < colored * 0.3, "depois do pingo o miolo volta a ser água limpa");
});

test("fonte de água limpa lava a tinta em volta", () => {
  const W = 300;
  const H = 300;
  const { nx, ny } = gridSize(W, H);
  const grid = new InkGrid(nx, ny);
  for (let k = 0; k < nx * ny; k++) grid.r[k] = 1;
  const sg = emptyStampGrid(nx * ny);
  stampsToGrid([newStamp("fonte", 0.5, 0.5, 1, "agua")], W, H, nx, ny, "tinta", sg);
  grid.setField(null, null, sg, W / nx, H / ny);
  // Água limpa não pinga: lava sem parar, mesmo fora do pingo.
  for (let i = 0; i < 120; i++) grid.step(1 / 60, 0, 0, false);
  const k = Math.floor(ny / 2) * nx + Math.floor(nx / 2);
  assert.ok(grid.r[k]! < 0.1);
});

test("tinta: amarelo com azul dá verde", () => {
  const mix = [0, 1, 2].map((i) => (yellow.absorb[i]! + blue.absorb[i]!) / 2);
  const [r, g, b] = cellColor(mix[0]!, mix[1]!, mix[2]!, "tinta");
  assert.ok(g > r && g > b, `rgb ${r} ${g} ${b}`);
});

test("tinta: amarelo com vermelho dá laranja", () => {
  const mix = [0, 1, 2].map((i) => (yellow.absorb[i]! + red.absorb[i]!) / 2);
  const [r, g, b] = cellColor(mix[0]!, mix[1]!, mix[2]!, "tinta");
  assert.ok(r > g && g > b && g > 0.2, `rgb ${r} ${g} ${b}`);
});

test("gás: vermelho com verde dá amarelo (luz somada)", () => {
  const mix = [0, 1, 2].map((i) => (red.glow[i]! + green.glow[i]!) / 2);
  const [r, g, b] = cellColor(mix[0]!, mix[1]!, mix[2]!, "gas");
  assert.ok(r > 0.6 && g > 0.6 && b < 0.45, `rgb ${r} ${g} ${b}`);
});

test("cada cor pura aparece com a cor do botão", () => {
  for (const p of PIGMENTS) {
    if (p.agua) continue;
    const [r, g, b] = cellColor(p.absorb[0], p.absorb[1], p.absorb[2], "tinta");
    const hex = `#${[r, g, b].map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("")}`;
    const want = Number.parseInt(p.swatch.slice(1), 16);
    const got = Number.parseInt(hex.slice(1), 16);
    for (const shift of [16, 8, 0]) {
      assert.ok(Math.abs(((want >> shift) & 255) - ((got >> shift) & 255)) <= 3, `${p.nome}: ${p.swatch} vs ${hex}`);
    }
  }
});

test("água dilui a tinta", () => {
  const grid = new InkGrid(40, 30);
  grid.deposit(20, 15, 3, red.absorb, 1);
  const before = grid.total();
  grid.wash(20, 15, 3, 0.9);
  // Mancha e lavagem do mesmo tamanho: sobra 1 − 0,9/2 = 55% da tinta.
  assert.ok(Math.abs(grid.total() / before - 0.55) < 0.02, `sobrou ${grid.total() / before}`);
});

test("gás some aos poucos e se espalha", () => {
  const grid = new InkGrid(40, 30);
  grid.deposit(20, 15, 2, green.glow, 1);
  const k = 15 * 40 + 20;
  const peak = grid.g[k]!;
  const before = grid.total();
  uniformField(grid, 0, 0);
  run(grid, 2, 3, 0.1);
  assert.ok(grid.total() < before * 0.9, "some");
  assert.ok(grid.g[k]! < peak * 0.8, "espalha");
});

test("mudar o tamanho da grade não perde a tinta", () => {
  const grid = new InkGrid(60, 40);
  grid.deposit(30, 20, 5, blue.absorb, 1);
  const meanBefore = grid.total() / (60 * 40);
  grid.resize(90, 60);
  const meanAfter = grid.total() / (90 * 60);
  assert.ok(Math.abs(meanAfter - meanBefore) / meanBefore < 0.05);
});

test("peças: direção de cada uma", () => {
  const W = 400;
  const H = 300;
  const nx = 80;
  const ny = 60;
  const at = (stamps: Stamp[], fx: number, fy: number) => {
    const sg = emptyStampGrid(nx * ny);
    stampsToGrid(stamps, W, H, nx, ny, "tinta", sg);
    const k = Math.floor(fy * ny) * nx + Math.floor(fx * nx);
    return { u: sg.u[k]!, v: sg.v[k]! };
  };
  const right = 0.5 + (0.15 * 300) / 400; // um raio do miolo à direita do centro
  const ccw = at([newStamp("redemoinho", 0.5, 0.5, 1, "azul")], right, 0.5);
  assert.ok(ccw.v < 0 && Math.abs(ccw.u) < Math.abs(ccw.v), "anti-horário sobe do lado direito");
  const cw = at([newStamp("redemoinho", 0.5, 0.5, -1, "azul")], right, 0.5);
  assert.ok(cw.v > 0, "horário desce do lado direito");
  const sink = at([newStamp("ralo", 0.5, 0.5, 1, "azul")], right, 0.5);
  assert.ok(sink.u < 0, "ralo puxa para dentro");
  const source = at([newStamp("fonte", 0.5, 0.5, 1, "azul")], right, 0.5);
  assert.ok(source.u > 0, "fonte empurra para fora");
  const jet = newStamp("correnteza", 0.3, 0.5, 1, "azul");
  jet.ang = Math.PI / 2; // para baixo
  const down = at([jet], 0.3, 0.6);
  assert.ok(down.v > 0 && Math.abs(down.u) < 1e-3, "correnteza segue a seta");
});

test("campo da equação: Redemoinho (−y, x) gira no sentido anti-horário", () => {
  const W = 200;
  const H = 200;
  const nx = 50;
  const ny = 50;
  const u = new Float32Array(nx * ny);
  const v = new Float32Array(nx * ny);
  equationToGrid((_x, y) => -y, (x) => x, { cx: 0, cy: 0, extent: 3 }, W, H, nx, ny, u, v);
  const k = 25 * nx + 40; // à direita do centro
  assert.ok(v[k]! < 0, "sobe na tela");
  const speeds = Array.from(u, (pu, i) => Math.hypot(pu, v[i]!)).sort((a, b) => a - b);
  const typical = speeds[Math.floor(speeds.length * 0.72)]!;
  assert.ok(Math.abs(typical - 60) < 6, `rapidez típica ${typical} (0,3 de 200 px)`);
});

test("acertar peças com o dedo", () => {
  const W = 400;
  const H = 300;
  const vortex = newStamp("redemoinho", 0.25, 0.5, 1, "azul");
  const jet = newStamp("correnteza", 0.6, 0.5, 1, "azul");
  assert.equal(hitStamp([vortex, jet], 102, 150, W, H)?.id, vortex.id);
  assert.equal(hitStamp([vortex, jet], 200, 30, W, H), null);
  const head = jetHead(jet, W, H);
  assert.deepEqual(hitStamp([vortex, jet], head.x, head.y, W, H), { id: jet.id, part: "ponta" });
  assert.deepEqual(hitStamp([vortex, jet], 0.6 * W + 30, 150, W, H), { id: jet.id, part: "corpo" });
});
