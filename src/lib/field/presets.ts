export type Preset = {
  id: string;
  name: string;
  blurb: string;
  vx: string;
  vy: string;
  extent: number;
};

export const PRESETS: Preset[] = [
  {
    id: "celulas",
    name: "Células",
    blurb: "Voltas fechadas que cobrem o plano.",
    vx: "sin(x) * cos(y)",
    vy: "-cos(x) * sin(y)",
    extent: Math.PI,
  },
  {
    id: "redemoinho",
    name: "Redemoinho",
    blurb: "Giro puro em volta do centro.",
    vx: "-y",
    vy: "x",
    extent: 3,
  },
  {
    id: "espiral",
    name: "Espiral",
    blurb: "Gira e vai caindo para dentro.",
    vx: "-y - 0.4 * x",
    vy: "x - 0.4 * y",
    extent: 3,
  },
  {
    id: "dipolo",
    name: "Dipolo",
    blurb: "Dois redemoinhos opostos, lado a lado.",
    vx: "-(y - 0.9) / (x^2 + (y - 0.9)^2 + 0.25) + (y + 0.9) / (x^2 + (y + 0.9)^2 + 0.25)",
    vy: "x / (x^2 + (y - 0.9)^2 + 0.25) - x / (x^2 + (y + 0.9)^2 + 0.25)",
    extent: 3.2,
  },
  {
    id: "pendulo",
    name: "Pêndulo",
    blurb: "O retrato de fase de um pêndulo balançando.",
    vx: "y",
    vy: "-sin(x)",
    extent: 5,
  },
  {
    id: "sela",
    name: "Sela",
    blurb: "Estica para um lado e aperta para o outro.",
    vx: "x",
    vy: "-y",
    extent: 3,
  },
  {
    id: "faixas",
    name: "Faixas",
    blurb: "Correntes paralelas, mais rápidas em faixas.",
    vx: "sin(y)",
    vy: "0",
    extent: 3.4,
  },
  {
    id: "fonte",
    name: "Fonte",
    blurb: "Tudo sai do centro.",
    vx: "x",
    vy: "y",
    extent: 3,
  },
];

export function normalizeExpr(source: string): string {
  return source.trim().replace(/\s+/g, "").toLowerCase();
}

export function matchingPreset(vx: string, vy: string): string | null {
  const a = normalizeExpr(vx);
  const b = normalizeExpr(vy);
  return PRESETS.find((preset) => normalizeExpr(preset.vx) === a && normalizeExpr(preset.vy) === b)?.id ?? null;
}
