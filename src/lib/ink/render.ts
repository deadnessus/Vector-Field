// Transforma a grade em pixels (RGBA), uma célula por pixel. O canvas depois amplia
// a imagem com suavização.

import { PAPER, SMOKE, type Material } from "./pigments.ts";
import type { InkGrid } from "./sim.ts";

const STEPS = 256;
const RANGE = 8;
/** e^(−x) para x de 0 a 8 em passos de 1/256 (mais rápido que Math.exp em cada pixel). */
const EXP = new Float32Array(STEPS * RANGE + 1);
for (let i = 0; i < EXP.length; i++) EXP[i] = Math.exp(-i / STEPS);
const LAST = EXP.length - 1;

function lut(x: number): number {
  const i = (x * STEPS) | 0;
  return EXP[i < 0 ? 0 : i > LAST ? LAST : i]!;
}

/** Cor de uma célula, de 0 a 1 (usada pelos testes e pelo desenho). */
export function cellColor(r: number, g: number, b: number, material: Material): [number, number, number] {
  if (material === "tinta") {
    return [PAPER[0] * lut(r), PAPER[1] * lut(g), PAPER[2] * lut(b)];
  }
  return [
    SMOKE[0] + (1 - SMOKE[0]) * (1 - lut(r)),
    SMOKE[1] + (1 - SMOKE[1]) * (1 - lut(g)),
    SMOKE[2] + (1 - SMOKE[2]) * (1 - lut(b)),
  ];
}

/** Preenche `data` (RGBA, nx × ny) com a cor do tanque. */
export function renderInk(grid: InkGrid, data: Uint8ClampedArray, material: Material): void {
  const n = grid.nx * grid.ny;
  const { r, g, b } = grid;
  if (material === "tinta") {
    const pr = PAPER[0] * 255;
    const pg = PAPER[1] * 255;
    const pb = PAPER[2] * 255;
    for (let k = 0, p = 0; k < n; k++, p += 4) {
      data[p] = pr * lut(r[k]!);
      data[p + 1] = pg * lut(g[k]!);
      data[p + 2] = pb * lut(b[k]!);
      data[p + 3] = 255;
    }
    return;
  }
  const br = SMOKE[0] * 255;
  const bg = SMOKE[1] * 255;
  const bb = SMOKE[2] * 255;
  const sr = 255 - br;
  const sg = 255 - bg;
  const sb = 255 - bb;
  for (let k = 0, p = 0; k < n; k++, p += 4) {
    data[p] = br + sr * (1 - lut(r[k]!));
    data[p + 1] = bg + sg * (1 - lut(g[k]!));
    data[p + 2] = bb + sb * (1 - lut(b[k]!));
    data[p + 3] = 255;
  }
}
