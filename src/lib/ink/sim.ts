// A grade da tinta: cada célula guarda quanto de cor tem (3 números: vermelho, verde,
// azul). A cada quadro, cada célula pergunta "de onde veio a água que está aqui agora?"
// (volta um passinho pelo campo, método semi-Lagrangiano com 2 passos, RK2) e pega a cor
// de lá, com a correção de MacCormack para não borrar. É assim que o campo leva, estica e
// dobra a tinta até misturar.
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
  // Trabalho do MacCormack: a volta para conferir o erro e o ponto de partida de cada célula.
  private r3: Float32Array;
  private g3: Float32Array;
  private b3: Float32Array;
  private fromX: Float32Array;
  private fromY: Float32Array;
  private readonly s = new Float64Array(3);
  private readonly p = new Float64Array(2);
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
    this.r3 = new Float32Array(n);
    this.g3 = new Float32Array(n);
    this.b3 = new Float32Array(n);
    this.fromX = new Float32Array(n);
    this.fromY = new Float32Array(n);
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
    this.r3 = new Float32Array(n);
    this.g3 = new Float32Array(n);
    this.b3 = new Float32Array(n);
    this.fromX = new Float32Array(n);
    this.fromY = new Float32Array(n);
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

  /**
   * Leva a cor pelo campo por `dt` segundos (MacCormack com limitador):
   *  1. para trás: cada célula pega a cor de onde a água veio (semi-Lagrangiano, RK2);
   *  2. para frente: leva esse resultado de volta; se o método fosse perfeito, daria a cor
   *     de antes. A diferença é o "borrão" que a grade criou;
   *  3. corrige metade desse erro, sem passar das cores que havia em volta do ponto de
   *     partida (assim nada fica mais escuro ou mais claro do que já existia).
   * Fica bem mais nítido: a tinta forma fios finos em vez de virar névoa.
   */
  private advect(dt: number): void {
    const { nx, ny, u, v, r, g, b, r2, g2, b2, r3, g3, b3, fromX, fromY, s, p } = this;
    const maxX = nx - 1;
    const maxY = ny - 1;
    // 1) para trás: r2 = cor de onde a água veio
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        if (u[k] === 0 && v[k] === 0) {
          r2[k] = r[k]!;
          g2[k] = g[k]!;
          b2[k] = b[k]!;
          fromX[k] = Number.NaN;
          continue;
        }
        this.trace(i, j, k, -dt);
        const fx = p[0]!;
        const fy = p[1]!;
        fromX[k] = fx;
        fromY[k] = fy;
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        if (x0 >= 0 && y0 >= 0 && x0 < maxX && y0 < maxY) {
          const tx = fx - x0;
          const ty = fy - y0;
          const c00 = y0 * nx + x0;
          const c01 = c00 + nx;
          const w00 = (1 - tx) * (1 - ty);
          const w10 = tx * (1 - ty);
          const w01 = (1 - tx) * ty;
          const w11 = tx * ty;
          r2[k] = r[c00]! * w00 + r[c00 + 1]! * w10 + r[c01]! * w01 + r[c01 + 1]! * w11;
          g2[k] = g[c00]! * w00 + g[c00 + 1]! * w10 + g[c01]! * w01 + g[c01 + 1]! * w11;
          b2[k] = b[c00]! * w00 + b[c00 + 1]! * w10 + b[c01]! * w01 + b[c01 + 1]! * w11;
        } else {
          this.sample(r, g, b, fx, fy);
          r2[k] = s[0]!;
          g2[k] = s[1]!;
          b2[k] = s[2]!;
        }
      }
    }
    // 2) e 3) para frente a partir de r2, e corrige metade do erro em r3
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        const fx = fromX[k]!;
        const fy = fromY[k]!;
        // Parado, ou perto da borda (água entrando ou saindo): fica sem correção.
        if (fx !== fx || fx < 0 || fx >= maxX || fy < 0 || fy >= maxY) {
          r3[k] = r2[k]!;
          g3[k] = g2[k]!;
          b3[k] = b2[k]!;
          continue;
        }
        // Para frente: o mesmo caminho de volta, ao contrário (a curva do caminho já foi
        // levada em conta na ida; o limitador segura qualquer exagero).
        const tx = 2 * i - fx;
        const ty = 2 * j - fy;
        if (tx < 0 || tx >= maxX || ty < 0 || ty >= maxY) {
          r3[k] = r2[k]!;
          g3[k] = g2[k]!;
          b3[k] = b2[k]!;
          continue;
        }
        // Volta (bilinear em r2).
        const bx = tx | 0;
        const by = ty | 0;
        const ax = tx - bx;
        const ay = ty - by;
        const d00 = by * nx + bx;
        const d01 = d00 + nx;
        const q00 = (1 - ax) * (1 - ay);
        const q10 = ax * (1 - ay);
        const q01 = (1 - ax) * ay;
        const q11 = ax * ay;
        // Limite: a cor nova fica entre a menor e a maior dos 4 vizinhos do ponto de partida.
        const c00 = (fy | 0) * nx + (fx | 0);
        const c01 = c00 + nx;
        let a0 = r[c00]!;
        let a1 = r[c00 + 1]!;
        let a2 = r[c01]!;
        let a3 = r[c01 + 1]!;
        let lo = a0 < a1 ? a0 : a1;
        let hi = a0 < a1 ? a1 : a0;
        if (a2 < lo) lo = a2;
        if (a2 > hi) hi = a2;
        if (a3 < lo) lo = a3;
        if (a3 > hi) hi = a3;
        let back = r2[d00]! * q00 + r2[d00 + 1]! * q10 + r2[d01]! * q01 + r2[d01 + 1]! * q11;
        let c = r2[k]! + 0.5 * (r[k]! - back);
        r3[k] = c < lo ? lo : c > hi ? hi : c;
        a0 = g[c00]!;
        a1 = g[c00 + 1]!;
        a2 = g[c01]!;
        a3 = g[c01 + 1]!;
        lo = a0 < a1 ? a0 : a1;
        hi = a0 < a1 ? a1 : a0;
        if (a2 < lo) lo = a2;
        if (a2 > hi) hi = a2;
        if (a3 < lo) lo = a3;
        if (a3 > hi) hi = a3;
        back = g2[d00]! * q00 + g2[d00 + 1]! * q10 + g2[d01]! * q01 + g2[d01 + 1]! * q11;
        c = g2[k]! + 0.5 * (g[k]! - back);
        g3[k] = c < lo ? lo : c > hi ? hi : c;
        a0 = b[c00]!;
        a1 = b[c00 + 1]!;
        a2 = b[c01]!;
        a3 = b[c01 + 1]!;
        lo = a0 < a1 ? a0 : a1;
        hi = a0 < a1 ? a1 : a0;
        if (a2 < lo) lo = a2;
        if (a2 > hi) hi = a2;
        if (a3 < lo) lo = a3;
        if (a3 > hi) hi = a3;
        back = b2[d00]! * q00 + b2[d00 + 1]! * q10 + b2[d01]! * q01 + b2[d01 + 1]! * q11;
        c = b2[k]! + 0.5 * (b[k]! - back);
        b3[k] = c < lo ? lo : c > hi ? hi : c;
      }
    }
    // r3 vira a cor atual; os outros dois ficam de rascunho.
    this.r = r3;
    this.g = g3;
    this.b = b3;
    this.r3 = r;
    this.g3 = g;
    this.b3 = b;
  }

  /** Anda `dt` segundos pelo campo a partir do centro da célula (i, j) (RK2). Resultado em `p`. */
  private trace(i: number, j: number, k: number, dt: number): void {
    const { nx, ny, u, v, p } = this;
    const maxX = nx - 1;
    const maxY = ny - 1;
    let mx = i + 0.5 * dt * u[k]!;
    let my = j + 0.5 * dt * v[k]!;
    if (mx < 0) mx = 0;
    else if (mx > maxX) mx = maxX;
    if (my < 0) my = 0;
    else if (my > maxY) my = maxY;
    const x0 = mx | 0;
    const y0 = my | 0;
    const x1 = x0 < maxX ? x0 + 1 : x0;
    const y1 = y0 < maxY ? y0 + 1 : y0;
    const fx = mx - x0;
    const fy = my - y0;
    const a = y0 * nx + x0;
    const c = y0 * nx + x1;
    const d = y1 * nx + x0;
    const e = y1 * nx + x1;
    const wa = (1 - fx) * (1 - fy);
    const wc = fx * (1 - fy);
    const wd = (1 - fx) * fy;
    const we = fx * fy;
    p[0] = i + dt * (u[a]! * wa + u[c]! * wc + u[d]! * wd + u[e]! * we);
    p[1] = j + dt * (v[a]! * wa + v[c]! * wc + v[d]! * wd + v[e]! * we);
  }

  /** Cor (bilinear) em (x, y); fora do tanque é água limpa. Resultado em `s`. */
  private sample(R: Float32Array, G: Float32Array, B: Float32Array, x: number, y: number): void {
    const { nx, ny, s } = this;
    const maxX = nx - 1;
    const maxY = ny - 1;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = x - x0;
    const ty = y - y0;
    const q00 = (1 - tx) * (1 - ty);
    const q10 = tx * (1 - ty);
    const q01 = (1 - tx) * ty;
    const q11 = tx * ty;
    if (x0 >= 0 && y0 >= 0 && x0 < maxX && y0 < maxY) {
      const c00 = y0 * nx + x0;
      const c10 = c00 + 1;
      const c01 = c00 + nx;
      const c11 = c01 + 1;
      s[0] = R[c00]! * q00 + R[c10]! * q10 + R[c01]! * q01 + R[c11]! * q11;
      s[1] = G[c00]! * q00 + G[c10]! * q10 + G[c01]! * q01 + G[c11]! * q11;
      s[2] = B[c00]! * q00 + B[c10]! * q10 + B[c01]! * q01 + B[c11]! * q11;
      return;
    }
    let sr = 0;
    let sg = 0;
    let sb = 0;
    const in0x = x0 >= 0 && x0 <= maxX;
    const in1x = x0 + 1 >= 0 && x0 + 1 <= maxX;
    const in0y = y0 >= 0 && y0 <= maxY;
    const in1y = y0 + 1 >= 0 && y0 + 1 <= maxY;
    if (in0x && in0y) {
      const c = y0 * nx + x0;
      sr += R[c]! * q00;
      sg += G[c]! * q00;
      sb += B[c]! * q00;
    }
    if (in1x && in0y) {
      const c = y0 * nx + x0 + 1;
      sr += R[c]! * q10;
      sg += G[c]! * q10;
      sb += B[c]! * q10;
    }
    if (in0x && in1y) {
      const c = (y0 + 1) * nx + x0;
      sr += R[c]! * q01;
      sg += G[c]! * q01;
      sb += B[c]! * q01;
    }
    if (in1x && in1y) {
      const c = (y0 + 1) * nx + x0 + 1;
      sr += R[c]! * q11;
      sg += G[c]! * q11;
      sb += B[c]! * q11;
    }
    s[0] = sr;
    s[1] = sg;
    s[2] = sb;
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
