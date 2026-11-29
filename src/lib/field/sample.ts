import type { FieldFn } from "@/lib/field/expr";

export type Sample = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  curl: number;
  div: number;
  ok: boolean;
};

const DIRS = [
  "leste",
  "nordeste",
  "norte",
  "noroeste",
  "oeste",
  "sudoeste",
  "sul",
  "sudeste",
] as const;

export function sampleField(vx: FieldFn, vy: FieldFn, x: number, y: number): Sample {
  const h = 1e-3;
  const vx0 = vx(x, y);
  const vy0 = vy(x, y);
  const dvxdx = (vx(x + h, y) - vx(x - h, y)) / (2 * h);
  const dvxdy = (vx(x, y + h) - vx(x, y - h)) / (2 * h);
  const dvydx = (vy(x + h, y) - vy(x - h, y)) / (2 * h);
  const dvydy = (vy(x, y + h) - vy(x, y - h)) / (2 * h);
  const ok = [vx0, vy0, dvxdx, dvxdy, dvydx, dvydy].every(Number.isFinite);
  return {
    x,
    y,
    vx: ok ? vx0 : NaN,
    vy: ok ? vy0 : NaN,
    speed: ok ? Math.hypot(vx0, vy0) : NaN,
    curl: ok ? dvydx - dvxdy : NaN,
    div: ok ? dvxdx + dvydy : NaN,
    ok,
  };
}

export function fmt(n: number): string {
  if (!Number.isFinite(n)) return "—";
  const a = Math.abs(n);
  // Derivadas numéricas deixam "ruído" perto de zero (2.8e-14): isso é zero.
  if (a < 1e-6) return (0).toFixed(2);
  if (a >= 1000 || a < 0.01) return n.toExponential(1);
  return n.toFixed(2);
}

export function describeSample(sample: Sample): string {
  if (!sample.ok) return "Sem valor aqui.";
  if (sample.speed < 1e-4) return "Quase parado aqui.";
  let angle = Math.atan2(sample.vy, sample.vx);
  if (angle < 0) angle += Math.PI * 2;
  const dir = DIRS[Math.round(angle / (Math.PI / 4)) % 8] ?? "leste";
  const spin =
    Math.abs(sample.curl) < 0.05
      ? "quase sem girar"
      : sample.curl > 0
        ? "girando no sentido anti-horário"
        : "girando no sentido horário";
  const spread =
    Math.abs(sample.div) < 0.05
      ? "sem espalhar nem juntar"
      : sample.div > 0
        ? "espalhando"
        : "juntando";
  return `Aponta para o ${dir}, ${spin}, ${spread}.`;
}
