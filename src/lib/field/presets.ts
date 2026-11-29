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
    id: "cells",
    name: "Cells",
    blurb: "Closed loops that tile the plane.",
    vx: "sin(x) * cos(y)",
    vy: "-cos(x) * sin(y)",
    extent: Math.PI,
  },
  {
    id: "whirl",
    name: "Whirl",
    blurb: "Pure rotation around the origin.",
    vx: "-y",
    vy: "x",
    extent: 3,
  },
  {
    id: "spiral",
    name: "Spiral",
    blurb: "Rotation that slowly falls inward.",
    vx: "-y - 0.4 * x",
    vy: "x - 0.4 * y",
    extent: 3,
  },
  {
    id: "dipole",
    name: "Dipole",
    blurb: "Two opposite whirls side by side.",
    vx: "-(y - 0.9) / (x^2 + (y - 0.9)^2 + 0.25) + (y + 0.9) / (x^2 + (y + 0.9)^2 + 0.25)",
    vy: "x / (x^2 + (y - 0.9)^2 + 0.25) - x / (x^2 + (y + 0.9)^2 + 0.25)",
    extent: 3.2,
  },
  {
    id: "pendulum",
    name: "Pendulum",
    blurb: "Phase portrait of a swinging bob.",
    vx: "y",
    vy: "-sin(x)",
    extent: 5,
  },
  {
    id: "saddle",
    name: "Saddle",
    blurb: "Stretches one way, squeezes the other.",
    vx: "x",
    vy: "-y",
    extent: 3,
  },
  {
    id: "lanes",
    name: "Lanes",
    blurb: "Parallel streams, faster in bands.",
    vx: "sin(y)",
    vy: "0",
    extent: 3.4,
  },
  {
    id: "fountain",
    name: "Fountain",
    blurb: "Everything leaves the origin.",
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
