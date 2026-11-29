// A grade da tinta: cada célula guarda quanto de cor tem (3 números: vermelho, verde,
// azul). A cada quadro, cada célula pergunta "de onde veio a água que está aqui agora?"
// (volta um passinho pelo campo, método semi-Lagrangiano com 2 passos, RK2) e pega a cor
// de lá. É assim que o campo leva, estica e dobra a tinta até misturar.
//
// Sem DOM e sem React: dá para testar com `node --test`.

import type { FieldFn } from "../field/expr.ts";
import type { Rgb } from "./pigments.ts";
import type { StampGrid } from "./stamps.ts";

/** Teto de cor numa célula (tinta mais escura que isso já é quase preta). */
export const MAX_AMOUNT = 7;

/** Quantas células cabem num tanque W × H pixels: no máximo ~60 mil, cada uma com 2,5 px ou mais. */
export function gridSize(W: number, H: number, maxCells = 60000, minCellPx = 2.5): { nx: number; ny: number } {
  const cell = Math.max(minCellPx, Math.sqrt((Math.max(1, W) * Math.max(1, H)) / maxCells));
  return { nx: Math.max(8, Math.round(W / cell)), ny: Math.max(8, Math.round(H / cell)) };
}

export class InkGrid {
  nx: number;
  ny: number;
  /** Cor de cada célula: absorção (tinta) ou brilho (gás). */
  r: Float32Array;
  g: Float32Array;
  b: Float32Array;
  private r2: Float32Array;
  private g2: Float32Array;
  private b2: Float32Array;
  /** Velocidade em células por segundo. */
  u: Float32Array;
  v: Float32Array;
  maxSpeed = 0;
  private sink: Float32Array | null = null;
  private emit: Float32Array | null = null;
  private emitColor: Float32Array | null = null;
  private emitPulse: Uint8Array | null = null;
  private sinkList: Int32Array = new Int32Array(0);
  private emitList: Int32Array = new Int32Array(0);

  constructor(nx: number, ny: number) {
    this.nx = nx;
    this.ny = ny;
    const n = nx * ny;
    this.r = new Float32Array(n);
    this.g = new Float32Array(n);
    this.b = new Float32Array(n);
    this.r2 = new Float32Array(n);
    this.g2 = new Float32Array(n);
    this.b2 = new Float32Array(n);
    this.u = new Float32Array(n);
    this.v = new Float32Array(n);
  }

  /** Muda o tamanho da grade sem perder a tinta (redimensiona a imagem). */
  resize(nx: number, ny: number): void {
    if (nx === this.nx && ny === this.ny) return;
    const old = { nx: this.nx, ny: this.ny, r: this.r, g: this.g, b: this.b };
    const n = nx * ny;
    this.nx = nx;
    this.ny = ny;
    this.r = new Float32Array(n);
    this.g = new Float32Array(n);
    this.b = new Float32Array(n);
    this.r2 = new Float32Array(n);
    this.g2 = new Float32Array(n);
    this.b2 = new Float32Array(n);
    this.u = new Float32Array(n);
    this.v = new Float32Array(n);
    this.maxSpeed = 0;
    this.sink = null;
    this.emit = null;
    this.emitColor = null;
    this.emitPulse = null;
    this.sinkList = new Int32Array(0);
    this.emitList = new Int32Array(0);
    for (let j = 0; j < ny; j++) {
      const sy = Math.min(old.ny - 1, Math.max(0, ((j + 0.5) * old.ny) / ny - 0.5));
      const y0 = Math.floor(sy);
      const y1 = Math.min(old.ny - 1, y0 + 1);
      const ty = sy - y0;
      for (let i = 0; i < nx; i++) {
        const sx = Math.min(old.nx - 1, Math.max(0, ((i + 0.5) * old.nx) / nx - 0.5));
        const x0 = Math.floor(sx);
        const x1 = Math.min(old.nx - 1, x0 + 1);
        const tx = sx - x0;
        const a = y0 * old.nx + x0;
        const b = y0 * old.nx + x1;
        const c = y1 * old.nx + x0;
        const d = y1 * old.nx + x1;
        const k = j * nx + i;
        const wa = (1 - tx) * (1 - ty);
        const wb = tx * (1 - ty);
        const wc = (1 - tx) * ty;
        const wd = tx * ty;
        this.r[k] = old.r[a]! * wa + old.r[b]! * wb + old.r[c]! * wc + old.r[d]! * wd;
        this.g[k] = old.g[a]! * wa + old.g[b]! * wb + old.g[c]! * wc + old.g[d]! * wd;
        this.b[k] = old.b[a]! * wa + old.b[b]! * wb + old.b[c]! * wc + old.b[d]! * wd;
      }
    }
  }

  /** Esvazia o tanque (água limpa). */
  clear(): void {
    this.r.fill(0);
    this.g.fill(0);
    this.b.fill(0);
  }

  /**
   * Junta o campo da água (equação, em pixels/s, pode faltar) com o das peças e guarda
   * em células por segundo. `cw` e `ch` são a largura e a altura de uma célula em pixels.
   */
  setField(baseU: Float32Array | null, baseV: Float32Array | null, stamps: StampGrid, cw: number, ch: number): void {
    const n = this.nx * this.ny;
    let max = 0;
    for (let k = 0; k < n; k++) {
      const pu = (baseU ? baseU[k]! : 0) + stamps.u[k]!;
      const pv = (baseV ? baseV[k]! : 0) + stamps.v[k]!;
      const cu = pu / cw;
      const cv = pv / ch;
      this.u[k] = cu;
      this.v[k] = cv;
      const m = cu * cu + cv * cv;
      if (m > max) max = m;
    }
    this.maxSpeed = Math.sqrt(max);
    this.sink = stamps.sink;
    this.emit = stamps.emit;
    this.emitColor = stamps.emitColor;
    this.emitPulse = stamps.emitPulse;
    this.sinkList = indexOfPositive(stamps.sink);
    this.emitList = indexOfPositive(stamps.emit);
  }

  /**
   * Anda `dt` segundos. `diffusion` em células²/s (a cor se espalha sozinha),
   * `fade` por segundo (o gás some aos poucos). `dripping` = false: as fontes
   * coloridas estão entre um pingo e outro (soltam água limpa).
   */
  step(dt: number, diffusion = 0, fade = 0, dripping = true): void {
    if (dt <= 0) return;
    // Passos menores quando o campo é rápido: no máximo ~3 células por passo.
    const parts = Math.min(6, Math.max(1, Math.ceil((this.maxSpeed * dt) / 3)));
    const h = dt / parts;
    for (let p = 0; p < parts; p++) {
      if (this.maxSpeed > 0) this.advect(h);
      this.applySources(h, dripping);
    }
    const alpha = Math.min(0.24, diffusion * dt);
    const keep = fade > 0 ? Math.exp(-fade * dt) : 1;
    if (alpha > 1e-5 || keep < 1) this.diffuse(alpha, keep);
  }

  /** Joga cor: uma mancha redonda (gaussiana) no ponto (cx, cy) em células. */
  deposit(cx: number, cy: number, radius: number, color: Rgb, amount: number): void {
    const { nx, ny } = this;
    const reach = radius * 2.2;
    const i0 = Math.max(0, Math.floor(cx - reach));
    const i1 = Math.min(nx - 1, Math.ceil(cx + reach));
    const j0 = Math.max(0, Math.floor(cy - reach));
    const j1 = Math.min(ny - 1, Math.ceil(cy + reach));
    const inv = 1 / Math.max(1e-6, radius * radius);
    const [cr, cg, cb] = color;
    for (let j = j0; j <= j1; j++) {
      const dy = j - cy;
      for (let i = i0; i <= i1; i++) {
        const dx = i - cx;
        const w = Math.exp(-(dx * dx + dy * dy) * inv) * amount;
        if (w < 0.003) continue;
        const k = j * nx + i;
        this.r[k] = Math.min(MAX_AMOUNT, this.r[k]! + cr * w);
        this.g[k] = Math.min(MAX_AMOUNT, this.g[k]! + cg * w);
        this.b[k] = Math.min(MAX_AMOUNT, this.b[k]! + cb * w);
      }
    }
  }

  /** Água limpa: dilui a cor em volta de (cx, cy). `strength` de 0 a 1. */
  wash(cx: number, cy: number, radius: number, strength: number): void {
    const { nx, ny } = this;
    const reach = radius * 2.2;
    const i0 = Math.max(0, Math.floor(cx - reach));
    const i1 = Math.min(nx - 1, Math.ceil(cx + reach));
    const j0 = Math.max(0, Math.floor(cy - reach));
    const j1 = Math.min(ny - 1, Math.ceil(cy + reach));
    const inv = 1 / Math.max(1e-6, radius * radius);
    for (let j = j0; j <= j1; j++) {
      const dy = j - cy;
      for (let i = i0; i <= i1; i++) {
        const dx = i - cx;
        const w = Math.exp(-(dx * dx + dy * dy) * inv) * strength;
        if (w < 0.003) continue;
        const k = j * nx + i;
        const keep = 1 - Math.min(1, w);
        this.r[k] = this.r[k]! * keep;
        this.g[k] = this.g[k]! * keep;
        this.b[k] = this.b[k]! * keep;
      }
    }
  }

  /** Velocidade (células/s) num ponto qualquer, interpolada. */
  velocityAt(x: number, y: number): [number, number] {
    const { nx, ny, u, v } = this;
    const sx = Math.min(nx - 1, Math.max(0, x));
    const sy = Math.min(ny - 1, Math.max(0, y));
    const x0 = Math.floor(sx);
    const y0 = Math.floor(sy);
    const x1 = Math.min(nx - 1, x0 + 1);
    const y1 = Math.min(ny - 1, y0 + 1);
    const tx = sx - x0;
    const ty = sy - y0;
    const a = y0 * nx + x0;
    const b = y0 * nx + x1;
    const c = y1 * nx + x0;
    const d = y1 * nx + x1;
    const wa = (1 - tx) * (1 - ty);
    const wb = tx * (1 - ty);
    const wc = (1 - tx) * ty;
    const wd = tx * ty;
    return [u[a]! * wa + u[b]! * wb + u[c]! * wc + u[d]! * wd, v[a]! * wa + v[b]! * wb + v[c]! * wc + v[d]! * wd];
  }

  /** Soma de toda a cor do tanque (usada nos testes). */
  total(): number {
    let s = 0;
    for (let k = 0; k < this.r.length; k++) s += this.r[k]! + this.g[k]! + this.b[k]!;
    return s;
  }

  private advect(dt: number): void {
    const { nx, ny, u, v, r, g, b, r2, g2, b2 } = this;
    const maxX = nx - 1;
    const maxY = ny - 1;
    for (let j = 0; j < ny; j++) {
      const row = j * nx;
      for (let i = 0; i < nx; i++) {
        const k = row + i;
        const uk = u[k]!;
        const vk = v[k]!;
        if (uk === 0 && vk === 0) {
          r2[k] = r[k]!;
          g2[k] = g[k]!;
          b2[k] = b[k]!;
          continue;
        }
        // Meio do caminho de volta (RK2): a velocidade de lá é mais certa.
        let mx = i - 0.5 * dt * uk;
        let my = j - 0.5 * dt * vk;
        if (mx < 0) mx = 0;
        else if (mx > maxX) mx = maxX;
        if (my < 0) my = 0;
        else if (my > maxY) my = maxY;
        const mx0 = mx | 0;
        const my0 = my | 0;
        const mx1 = mx0 < maxX ? mx0 + 1 : mx0;
        const my1 = my0 < maxY ? my0 + 1 : my0;
        const fx = mx - mx0;
        const fy = my - my0;
        const a00 = my0 * nx + mx0;
        const a10 = my0 * nx + mx1;
        const a01 = my1 * nx + mx0;
        const a11 = my1 * nx + mx1;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;
        const um = u[a00]! * w00 + u[a10]! * w10 + u[a01]! * w01 + u[a11]! * w11;
        const vm = v[a00]! * w00 + v[a10]! * w10 + v[a01]! * w01 + v[a11]! * w11;
        // De onde a água veio. Fora do tanque é água limpa.
        const sx = i - dt * um;
        const sy = j - dt * vm;
        const x0 = Math.floor(sx);
        const y0 = Math.floor(sy);
        const tx = sx - x0;
        const ty = sy - y0;
        const q00 = (1 - tx) * (1 - ty);
        const q10 = tx * (1 - ty);
        const q01 = (1 - tx) * ty;
        const q11 = tx * ty;
        let rr = 0;
        let gg = 0;
        let bb = 0;
        if (x0 >= 0 && y0 >= 0 && x0 < maxX && y0 < maxY) {
          const c00 = y0 * nx + x0;
          const c10 = c00 + 1;
          const c01 = c00 + nx;
          const c11 = c01 + 1;
          rr = r[c00]! * q00 + r[c10]! * q10 + r[c01]! * q01 + r[c11]! * q11;
          gg = g[c00]! * q00 + g[c10]! * q10 + g[c01]! * q01 + g[c11]! * q11;
          bb = b[c00]! * q00 + b[c10]! * q10 + b[c01]! * q01 + b[c11]! * q11;
        } else {
          const in0x = x0 >= 0 && x0 <= maxX;
          const in1x = x0 + 1 >= 0 && x0 + 1 <= maxX;
          const in0y = y0 >= 0 && y0 <= maxY;
          const in1y = y0 + 1 >= 0 && y0 + 1 <= maxY;
          if (in0x && in0y) {
            const c = y0 * nx + x0;
            rr += r[c]! * q00;
            gg += g[c]! * q00;
            bb += b[c]! * q00;
          }
          if (in1x && in0y) {
            const c = y0 * nx + x0 + 1;
            rr += r[c]! * q10;
            gg += g[c]! * q10;
            bb += b[c]! * q10;
          }
          if (in0x && in1y) {
            const c = (y0 + 1) * nx + x0;
            rr += r[c]! * q01;
            gg += g[c]! * q01;
            bb += b[c]! * q01;
          }
          if (in1x && in1y) {
            const c = (y0 + 1) * nx + x0 + 1;
            rr += r[c]! * q11;
            gg += g[c]! * q11;
            bb += b[c]! * q11;
          }
        }
        r2[k] = rr;
        g2[k] = gg;
        b2[k] = bb;
      }
    }
    this.r = r2;
    this.g = g2;
    this.b = b2;
    this.r2 = r;
    this.g2 = g;
    this.b2 = b;
  }

  private applySources(dt: number, dripping: boolean): void {
    const { r, g, b } = this;
    const sink = this.sink;
    if (sink) {
      for (let n = 0; n < this.sinkList.length; n++) {
        const k = this.sinkList[n]!;
        const keep = Math.exp(-sink[k]! * dt);
        r[k] = r[k]! * keep;
        g[k] = g[k]! * keep;
        b[k] = b[k]! * keep;
      }
    }
    const emit = this.emit;
    const color = this.emitColor;
    const pulse = this.emitPulse;
    if (emit && color) {
      for (let n = 0; n < this.emitList.length; n++) {
        const k = this.emitList[n]!;
        const a = 1 - Math.exp(-emit[k]! * dt);
        // Entre um pingo e outro a fonte colorida solta água limpa: saem anéis de cor.
        if (!dripping && pulse && pulse[k]) {
          r[k] = r[k]! * (1 - a);
          g[k] = g[k]! * (1 - a);
          b[k] = b[k]! * (1 - a);
          continue;
        }
        r[k] = r[k]! + (color[k * 3]! - r[k]!) * a;
        g[k] = g[k]! + (color[k * 3 + 1]! - g[k]!) * a;
        b[k] = b[k]! + (color[k * 3 + 2]! - b[k]!) * a;
      }
    }
  }

  private diffuse(alpha: number, keep: number): void {
    const { nx, ny, r, g, b, r2, g2, b2 } = this;
    for (let j = 0; j < ny; j++) {
      const row = j * nx;
      for (let i = 0; i < nx; i++) {
        const k = row + i;
        // Nas bordas a cor não vaza para fora (espelha a própria célula).
        const kl = i > 0 ? k - 1 : k;
        const kr = i < nx - 1 ? k + 1 : k;
        const ku = j > 0 ? k - nx : k;
        const kd = j < ny - 1 ? k + nx : k;
        const cr = r[k]!;
        const cg = g[k]!;
        const cb = b[k]!;
        r2[k] = (cr + alpha * (r[kl]! + r[kr]! + r[ku]! + r[kd]! - 4 * cr)) * keep;
        g2[k] = (cg + alpha * (g[kl]! + g[kr]! + g[ku]! + g[kd]! - 4 * cg)) * keep;
        b2[k] = (cb + alpha * (b[kl]! + b[kr]! + b[ku]! + b[kd]! - 4 * cb)) * keep;
      }
    }
    this.r = r2;
    this.g = g2;
    this.b = b2;
    this.r2 = r;
    this.g2 = g;
    this.b2 = b;
  }
}

function indexOfPositive(values: Float32Array): Int32Array {
  let count = 0;
  for (let k = 0; k < values.length; k++) if (values[k]! > 0) count++;
  const out = new Int32Array(count);
  let n = 0;
  for (let k = 0; k < values.length; k++) if (values[k]! > 0) out[n++] = k;
  return out;
}

export type WorldView = { cx: number; cy: number; extent: number };

/**
 * Campo de uma equação (aba Equações ou campo pronto) na grade, em pixels por segundo.
 * A velocidade é normalizada: a rapidez "típica" (72% das células são mais lentas)
 * vira 0,3 do lado menor por segundo, para qualquer equação andar num ritmo bom de ver.
 */
export function equationToGrid(
  vx: FieldFn,
  vy: FieldFn,
  view: WorldView,
  W: number,
  H: number,
  nx: number,
  ny: number,
  outU: Float32Array,
  outV: Float32Array,
): void {
  const S = Math.min(W, H);
  const halfH = view.extent * (H / Math.max(1, W));
  const mags: number[] = [];
  for (let j = 0; j < ny; j++) {
    const wy = view.cy - ((j + 0.5) / ny - 0.5) * 2 * halfH;
    for (let i = 0; i < nx; i++) {
      const wx = view.cx + ((i + 0.5) / nx - 0.5) * 2 * view.extent;
      const k = j * nx + i;
      const a = vx(wx, wy);
      const b = vy(wx, wy);
      if (!Number.isFinite(a) || !Number.isFinite(b)) {
        outU[k] = 0;
        outV[k] = 0;
        continue;
      }
      // Na equação o y cresce para cima; na tela, para baixo.
      outU[k] = a;
      outV[k] = -b;
      if ((k & 3) === 0) mags.push(Math.hypot(a, b));
    }
  }
  mags.sort((p, q) => p - q);
  const ref = mags.length ? mags[Math.floor((mags.length - 1) * 0.72)]! : 0;
  const scale = ref > 1e-9 ? (0.3 * S) / ref : 0;
  const cap = 0.9 * S;
  for (let k = 0; k < nx * ny; k++) {
    let pu = outU[k]! * scale;
    let pv = outV[k]! * scale;
    const m = Math.hypot(pu, pv);
    if (m > cap) {
      pu *= cap / m;
      pv *= cap / m;
    }
    outU[k] = pu;
    outV[k] = pv;
  }
}
