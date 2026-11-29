// Peças que a criança põe na água. Cada uma cria um pedaço do campo de vetores:
//   redemoinho: gira em volta de um ponto (anti-horário ou horário)
//   ralo:       puxa tudo para dentro, girando, e engole a tinta
//   fonte:      empurra tudo para fora e solta a cor escolhida (ou água limpa)
//   correnteza: empurra na direção da seta
// Tudo é medido pelo lado menor do tanque (S), para as peças ficarem do mesmo jeito
// no celular em pé, deitado ou no computador.

import type { Material, PigmentId } from "./pigments.ts";
import { pigmentById, pigmentVector } from "./pigments.ts";

export type StampKind = "redemoinho" | "ralo" | "fonte" | "correnteza";

export type Stamp = {
  id: number;
  kind: StampKind;
  /** Centro da peça (na correnteza, o começo da seta), de 0 a 1 da largura. */
  x: number;
  /** De 0 a 1 da altura (0 = em cima). */
  y: number;
  /** Redemoinho e ralo: 1 = anti-horário, −1 = horário. */
  giro: 1 | -1;
  /** Correnteza: direção da seta em radianos (y para baixo, como na tela). */
  ang: number;
  /** Correnteza: comprimento da seta (fração do lado menor). */
  len: number;
  /** Fonte: cor que sai dela. */
  cor: PigmentId;
};

/** Máximo de peças ao mesmo tempo (fica leve no celular e não vira bagunça). */
export const STAMP_LIMIT = 12;

/** Raio do miolo das peças redondas (fração do lado menor). */
export const CORE = 0.15;
const SPEED_VORTEX = 0.42;
const SPEED_SINK = 0.36;
const SPEED_SOURCE = 0.24;
const SPEED_JET = 0.55;
const JET_HALF_WIDTH = 0.075;
/** Até onde cada peça redonda alcança, em raios do miolo. */
const REACH = 3.2;

export const JET_MIN = 0.12;
export const JET_MAX = 0.9;

let nextId = 1;

export function newStamp(kind: StampKind, x: number, y: number, giro: 1 | -1, cor: PigmentId): Stamp {
  return { id: nextId++, kind, x, y, giro, ang: 0, len: 0.32, cor };
}

/** Força da peça redonda a uma distância r (1 no miolo, some longe): q·e^((1−q²)/2). */
export function profile(r: number, core: number): number {
  const q = r / core;
  return q * Math.exp(0.5 * (1 - q * q));
}

export type StampGrid = {
  /** Velocidade das peças em pixels por segundo. */
  u: Float32Array;
  v: Float32Array;
  /** Ralo: quanto da tinta some por segundo em cada célula. */
  sink: Float32Array;
  /** Fonte: com que pressa a célula vira a cor da fonte (por segundo). */
  emit: Float32Array;
  /** Fonte: a cor alvo (3 números por célula). */
  emitColor: Float32Array;
  /** 1 = fonte colorida, que pinga (cor e água limpa, alternando); 0 = fonte de água limpa. */
  emitPulse: Uint8Array;
};

export function emptyStampGrid(n: number): StampGrid {
  return {
    u: new Float32Array(n),
    v: new Float32Array(n),
    sink: new Float32Array(n),
    emit: new Float32Array(n),
    emitColor: new Float32Array(n * 3),
    emitPulse: new Uint8Array(n),
  };
}

/**
 * A fonte colorida pinga: solta cor por PULSE_ON s a cada PULSE_EVERY s e água limpa no
 * resto do tempo. Assim saem anéis de cor, e o tanque não fica todo de uma cor só.
 */
export const PULSE_EVERY = 1.4;
export const PULSE_ON = 0.35;

export function pulseOn(t: number): boolean {
  return t % PULSE_EVERY < PULSE_ON;
}

/** Ponta da seta da correnteza, em pixels. */
export function jetHead(s: Stamp, W: number, H: number): { x: number; y: number } {
  const L = s.len * Math.min(W, H);
  return { x: s.x * W + Math.cos(s.ang) * L, y: s.y * H + Math.sin(s.ang) * L };
}

/**
 * Escreve o campo das peças na grade nx × ny que cobre um tanque W × H pixels.
 * Zera tudo antes. Velocidades em pixels por segundo.
 */
export function stampsToGrid(
  stamps: readonly Stamp[],
  W: number,
  H: number,
  nx: number,
  ny: number,
  material: Material,
  out: StampGrid,
): void {
  out.u.fill(0);
  out.v.fill(0);
  out.sink.fill(0);
  out.emit.fill(0);
  out.emitColor.fill(0);
  out.emitPulse.fill(0);
  const S = Math.min(W, H);
  const cw = W / nx;
  const ch = H / ny;
  const a = CORE * S;

  for (const s of stamps) {
    if (s.kind === "correnteza") {
      addJet(s, W, H, nx, ny, cw, ch, S, out);
      continue;
    }
    const cx = s.x * W;
    const cy = s.y * H;
    const reach = REACH * a;
    const i0 = Math.max(0, Math.floor((cx - reach) / cw));
    const i1 = Math.min(nx - 1, Math.ceil((cx + reach) / cw));
    const j0 = Math.max(0, Math.floor((cy - reach) / ch));
    const j1 = Math.min(ny - 1, Math.ceil((cy + reach) / ch));
    const speed = (s.kind === "redemoinho" ? SPEED_VORTEX : s.kind === "ralo" ? SPEED_SINK : SPEED_SOURCE) * S;
    const sinkR = 0.55 * a;
    const emitR = 0.5 * a;
    const fountain = s.kind === "fonte" ? pigmentById(s.cor) : null;
    const target = fountain ? pigmentVector(fountain, material) : null;
    const pulse = fountain && !fountain.agua ? 1 : 0;
    // Mais clara que a tinta pura: a fonte tinge a água em vez de cobrir tudo.
    // O gás brilha mais, então a fonte de gás é ainda mais fraca.
    const targetScale = material === "tinta" ? 0.85 : 0.6;
    for (let j = j0; j <= j1; j++) {
      const py = (j + 0.5) * ch;
      const dy = py - cy;
      for (let i = i0; i <= i1; i++) {
        const px = (i + 0.5) * cw;
        const dx = px - cx;
        const r2 = dx * dx + dy * dy;
        if (r2 > reach * reach) continue;
        const k = j * nx + i;
        const r = Math.sqrt(r2);
        if (r > 1e-6) {
          const f = (speed * profile(r, a)) / r;
          if (s.kind === "redemoinho") {
            // Na tela o y cresce para baixo: anti-horário é (dy, −dx).
            out.u[k] += s.giro * f * dy;
            out.v[k] += s.giro * f * -dx;
          } else if (s.kind === "ralo") {
            out.u[k] += -f * dx + s.giro * 0.45 * f * dy;
            out.v[k] += -f * dy + s.giro * 0.45 * f * -dx;
          } else {
            out.u[k] += f * dx;
            out.v[k] += f * dy;
          }
        }
        if (s.kind === "ralo" && r < sinkR) {
          out.sink[k] = Math.max(out.sink[k], 7 * (1 - r / sinkR) + 0.8);
        }
        if (target && r < emitR) {
          const q = r / emitR;
          const rate = 5 * (1 - q * q);
          if (rate > out.emit[k]) {
            out.emit[k] = rate;
            out.emitColor[k * 3] = target[0] * targetScale;
            out.emitColor[k * 3 + 1] = target[1] * targetScale;
            out.emitColor[k * 3 + 2] = target[2] * targetScale;
            out.emitPulse[k] = pulse;
          }
        }
      }
    }
  }
}

function addJet(
  s: Stamp,
  W: number,
  H: number,
  nx: number,
  ny: number,
  cw: number,
  ch: number,
  S: number,
  out: StampGrid,
) {
  const L = s.len * S;
  const w = JET_HALF_WIDTH * S;
  const ux = Math.cos(s.ang);
  const uy = Math.sin(s.ang);
  const cx = s.x * W + (ux * L) / 2;
  const cy = s.y * H + (uy * L) / 2;
  const speed = SPEED_JET * S;
  const pad = 3 * w;
  const minX = Math.min(s.x * W, s.x * W + ux * L) - pad;
  const maxX = Math.max(s.x * W, s.x * W + ux * L) + pad;
  const minY = Math.min(s.y * H, s.y * H + uy * L) - pad;
  const maxY = Math.max(s.y * H, s.y * H + uy * L) + pad;
  const i0 = Math.max(0, Math.floor(minX / cw));
  const i1 = Math.min(nx - 1, Math.ceil(maxX / cw));
  const j0 = Math.max(0, Math.floor(minY / ch));
  const j1 = Math.min(ny - 1, Math.ceil(maxY / ch));
  for (let j = j0; j <= j1; j++) {
    const dy = (j + 0.5) * ch - cy;
    for (let i = i0; i <= i1; i++) {
      const dx = (i + 0.5) * cw - cx;
      const along = dx * ux + dy * uy;
      const across = -dx * uy + dy * ux;
      const side = Math.exp(-(across / w) * (across / w));
      const over = Math.abs(along) - L / 2;
      const ends = over <= 0 ? 1 : Math.exp(-(over / (1.3 * w)) * (over / (1.3 * w)));
      const f = side * ends;
      if (f < 0.01) continue;
      const k = j * nx + i;
      out.u[k] += speed * f * ux;
      out.v[k] += speed * f * uy;
    }
  }
}

export type Hit = { id: number; part: "corpo" | "ponta" };

/** Qual peça está debaixo do dedo (em pixels), a mais perto primeiro. */
export function hitStamp(stamps: readonly Stamp[], px: number, py: number, W: number, H: number, touch = 28): Hit | null {
  let best: Hit | null = null;
  let bestD = Infinity;
  for (const s of stamps) {
    if (s.kind === "correnteza") {
      const head = jetHead(s, W, H);
      const dHead = Math.hypot(px - head.x, py - head.y);
      if (dHead < touch && dHead < bestD) {
        best = { id: s.id, part: "ponta" };
        bestD = dHead;
      }
      const d = distToSegment(px, py, s.x * W, s.y * H, head.x, head.y);
      if (d < touch * 0.7 && d + 4 < bestD) {
        best = { id: s.id, part: "corpo" };
        bestD = d + 4;
      }
      continue;
    }
    const d = Math.hypot(px - s.x * W, py - s.y * H);
    if (d < touch && d < bestD) {
      best = { id: s.id, part: "corpo" };
      bestD = d;
    }
  }
  return best;
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const vx = bx - ax;
  const vy = by - ay;
  const len2 = vx * vx + vy * vy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len2)) : 0;
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}
