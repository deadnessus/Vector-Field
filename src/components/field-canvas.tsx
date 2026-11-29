import { useEffect, useRef, useState } from "react";
import type { FieldFn } from "@/lib/field/expr";
import { describeSample, fmt, sampleField, type Sample } from "@/lib/field/sample";

export type MotionMode = "lines" | "particles" | "both";

export type View = {
  cx: number;
  cy: number;
  extent: number;
};

type Props = {
  vx: FieldFn;
  vy: FieldFn;
  fieldKey: string;
  playing: boolean;
  /** false quando a aba está escondida: o desenho para e não gasta bateria. */
  active: boolean;
  density: number;
  motion: MotionMode;
  speed: number;
  scaleArrows: boolean;
  view: View;
  onView: (view: View) => void;
  stale: boolean;
};

type Pt = { x: number; y: number };

type Poly = {
  pts: Pt[];
  cum: number[];
  total: number;
  riders: number[];
};

type Particle = {
  x: number;
  y: number;
  trail: Pt[];
  stuck: number;
};

type Live = {
  vx: FieldFn;
  vy: FieldFn;
  fieldKey: string;
  playing: boolean;
  active: boolean;
  density: number;
  motion: MotionMode;
  speed: number;
  scaleArrows: boolean;
  view: View;
  onView: (view: View) => void;
};

const EXTENT_MIN = 0.45;
const EXTENT_MAX = 16;

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function halfHeight(view: View, width: number, height: number) {
  return view.extent * (height / Math.max(1, width));
}

function worldFromScreen(px: number, py: number, view: View, width: number, height: number): Pt {
  const halfH = halfHeight(view, width, height);
  return {
    x: view.cx + (px / width - 0.5) * view.extent * 2,
    y: view.cy - (py / height - 0.5) * halfH * 2,
  };
}

function screenFromWorld(p: Pt, view: View, width: number, height: number): Pt {
  const halfH = halfHeight(view, width, height);
  return {
    x: ((p.x - view.cx) / (view.extent * 2) + 0.5) * width,
    y: (0.5 - (p.y - view.cy) / (halfH * 2)) * height,
  };
}

function niceStep(span: number, splits: number) {
  const raw = Math.max(span, 1e-9) / splits;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const f = n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10;
  return f * pow;
}

function hashString(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function withAlpha(hex: string, alpha: number) {
  const h = hex.replace("#", "");
  if (h.length !== 6) return `rgba(244,244,245,${alpha})`;
  const n = Number.parseInt(h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function readInk() {
  const fg = getComputedStyle(document.documentElement).getPropertyValue("--color-fg").trim() || "#f4f4f5";
  const plot = getComputedStyle(document.documentElement).getPropertyValue("--color-plot").trim() || "#0c0d10";
  return { fg, plot };
}

function percentile(values: number[], p: number) {
  if (values.length === 0) return 1;
  const sorted = [...values].sort((a, b) => a - b);
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  if (lo === hi) return sorted[lo] ?? 1;
  const t = i - lo;
  return (sorted[lo] ?? 1) * (1 - t) + (sorted[hi] ?? 1) * t;
}

function fieldAt(vx: FieldFn, vy: FieldFn, x: number, y: number): Pt | null {
  const a = vx(x, y);
  const b = vy(x, y);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return { x: a, y: b };
}

function buildLines(live: Live, width: number, height: number, refMag: number): Poly[] {
  if (live.motion === "particles") return [];
  const halfH = halfHeight(live.view, width, height);
  const arc = live.view.extent / 42;
  const cols = live.motion === "both" ? 3 : 4;
  const rows = Math.max(2, Math.round(cols * (height / Math.max(1, width))));
  const lines: Poly[] = [];
  const rand = mulberry32(hashString(live.fieldKey));

  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const sx = live.view.cx - live.view.extent * 0.72 + ((i + 0.5) / cols) * live.view.extent * 1.44;
      const sy = live.view.cy - halfH * 0.72 + ((j + 0.5) / rows) * halfH * 1.44;
      if (nearLine(sx, sy, lines, arc * 2.2)) continue;
      const forward = trace(live, sx, sy, 1, 160, arc, refMag, halfH);
      const looped =
        forward.length > 12 &&
        Math.hypot((forward.at(-1)?.x ?? sx) - sx, (forward.at(-1)?.y ?? sy) - sy) < arc * 1.4;
      const backward = looped ? [] : trace(live, sx, sy, -1, 100, arc, refMag, halfH);
      const pts = [...backward.reverse(), { x: sx, y: sy }, ...forward];
      if (pts.length < 6) continue;
      const cum = [0];
      for (let k = 1; k < pts.length; k++) {
        const prev = pts[k - 1]!;
        const curr = pts[k]!;
        cum.push((cum[k - 1] ?? 0) + Math.hypot(curr.x - prev.x, curr.y - prev.y));
      }
      const total = cum[cum.length - 1] ?? 0;
      if (total < arc * 4) continue;
      lines.push({
        pts,
        cum,
        total,
        riders: [rand() * total],
      });
    }
  }
  return lines;
}

function nearLine(x: number, y: number, lines: Poly[], tol: number) {
  for (const line of lines) {
    for (let i = 0; i < line.pts.length; i += 4) {
      const p = line.pts[i]!;
      if (Math.hypot(p.x - x, p.y - y) < tol) return true;
    }
  }
  return false;
}

function trace(
  live: Live,
  x: number,
  y: number,
  dir: number,
  steps: number,
  arc: number,
  refMag: number,
  halfH: number,
) {
  const pts: Pt[] = [];
  const limitX = live.view.extent * 1.05;
  const limitY = halfH * 1.05;
  let px = x;
  let py = y;
  for (let i = 0; i < steps; i++) {
    const v = fieldAt(live.vx, live.vy, px, py);
    if (!v) break;
    const mag = Math.hypot(v.x, v.y);
    if (mag < refMag * 0.03) break;
    const s = (arc / mag) * dir;
    const mx = px + v.x * s * 0.5;
    const my = py + v.y * s * 0.5;
    const v2 = fieldAt(live.vx, live.vy, mx, my) ?? v;
    px += v2.x * s;
    py += v2.y * s;
    if (!Number.isFinite(px) || !Number.isFinite(py)) break;
    if (Math.abs(px - live.view.cx) > limitX || Math.abs(py - live.view.cy) > limitY) break;
    if (i > 10 && Math.hypot(px - x, py - y) < arc) {
      pts.push({ x, y });
      break;
    }
    pts.push({ x: px, y: py });
  }
  return pts;
}

function pointAlong(poly: Poly, distance: number): Pt {
  const total = poly.total || 1;
  let d = distance % total;
  if (d < 0) d += total;
  let lo = 1;
  let hi = poly.cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((poly.cum[mid] ?? 0) < d) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(1, lo);
  const d0 = poly.cum[i - 1] ?? 0;
  const d1 = poly.cum[i] ?? d0;
  const t = d1 === d0 ? 0 : (d - d0) / (d1 - d0);
  const a = poly.pts[i - 1] ?? poly.pts[0]!;
  const b = poly.pts[i] ?? a;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function spawnParticle(view: View, width: number, height: number): Particle {
  const halfH = halfHeight(view, width, height);
  return {
    x: view.cx + (Math.random() - 0.5) * view.extent * 2,
    y: view.cy + (Math.random() - 0.5) * halfH * 2,
    trail: [],
    stuck: 0,
  };
}

export function FieldCanvas({
  vx,
  vy,
  fieldKey,
  playing,
  active,
  density,
  motion,
  speed,
  scaleArrows,
  view,
  onView,
  stale,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const liveRef = useRef<Live>({
    vx,
    vy,
    fieldKey,
    playing,
    active,
    density,
    motion,
    speed,
    scaleArrows,
    view,
    onView,
  });
  liveRef.current = { vx, vy, fieldKey, playing, active, density, motion, speed, scaleArrows, view, onView };

  const [sample, setSample] = useState<Sample>(() => sampleField(vx, vy, view.cx, view.cy));
  const [hint, setHint] = useState<"move" | "pan" | "done">("move");
  const [finePointer, setFinePointer] = useState(true);
  const insideRef = useRef(false);

  useEffect(() => {
    setFinePointer(window.matchMedia("(pointer: fine)").matches);
  }, []);

  useEffect(() => {
    if (insideRef.current) return;
    setSample(sampleField(vx, vy, view.cx, view.cy));
  }, [vx, vy, view.cx, view.cy]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const size = { w: 1, h: 1, dpr: 1 };
    let lines: Poly[] = [];
    let particles: Particle[] = [];
    let particleKey = "";
    let lineSig = "";
    let lastLineBuild = 0;
    let refMag = 1;
    let disposed = false;
    let raf = 0;
    let last = performance.now();
    let ink = readInk();

    const measure = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      size.w = w;
      size.h = h;
      size.dpr = dpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ink = readInk();
    };

    const observer = new ResizeObserver(measure);
    observer.observe(wrap);
    measure();

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const current = liveRef.current.view;
      const localX = event.clientX - rect.left;
      const localY = event.clientY - rect.top;
      const sx = localX / rect.width;
      const sy = localY / rect.height;
      const world = worldFromScreen(localX, localY, current, rect.width, rect.height);
      const factor = event.deltaY > 0 ? 1.08 : 0.92;
      const extent = clamp(current.extent * factor, EXTENT_MIN, EXTENT_MAX);
      const halfH = extent * (rect.height / Math.max(1, rect.width));
      const next = {
        extent,
        cx: world.x - (sx - 0.5) * extent * 2,
        cy: world.y + (sy - 0.5) * halfH * 2,
      };
      liveRef.current.view = next;
      liveRef.current.onView(next);
      setHint("done");
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });

    const drawArrow = (from: Pt, to: Pt, alpha: number, width: number) => {
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      const dist = Math.hypot(to.x - from.x, to.y - from.y);
      const head = Math.min(5, dist * 0.36);
      ctx.strokeStyle = withAlpha(ink.fg, alpha);
      ctx.fillStyle = withAlpha(ink.fg, alpha);
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(to.x, to.y);
      ctx.lineTo(to.x - head * Math.cos(angle - 0.42), to.y - head * Math.sin(angle - 0.42));
      ctx.lineTo(to.x - head * Math.cos(angle + 0.42), to.y - head * Math.sin(angle + 0.42));
      ctx.closePath();
      ctx.fill();
    };

    const frame = (now: number) => {
      if (disposed) return;
      if (!liveRef.current.active) {
        last = now;
        raf = requestAnimationFrame(frame);
        return;
      }
      const dtFrame = Math.min(0.05, (now - last) / 1000);
      last = now;
      const live = liveRef.current;
      const { w, h, dpr } = size;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = ink.plot;
      ctx.fillRect(0, 0, w, h);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      const cols = live.density;
      const rows = Math.max(5, Math.round(live.density * (h / Math.max(1, w))));
      const halfH = halfHeight(live.view, w, h);
      const mags: number[] = [];
      const samples: { x: number; y: number; v: Pt }[] = [];
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const x = live.view.cx - live.view.extent + ((i + 0.5) / cols) * live.view.extent * 2;
          const y = live.view.cy - halfH + ((j + 0.5) / rows) * halfH * 2;
          const v = fieldAt(live.vx, live.vy, x, y);
          if (!v) continue;
          const mag = Math.hypot(v.x, v.y);
          mags.push(mag);
          samples.push({ x, y, v });
        }
      }
      refMag = Math.max(percentile(mags, 0.72), 1e-6);

      const step = niceStep(live.view.extent * 2, w < 520 ? 4 : 6);
      ctx.lineWidth = 1;
      ctx.strokeStyle = withAlpha(ink.fg, 0.07);
      ctx.beginPath();
      const xStart = Math.ceil((live.view.cx - live.view.extent) / step) * step;
      const yStart = Math.ceil((live.view.cy - halfH) / step) * step;
      for (let x = xStart; x < live.view.cx + live.view.extent; x += step) {
        const s = screenFromWorld({ x, y: 0 }, live.view, w, h);
        ctx.moveTo(s.x, 0);
        ctx.lineTo(s.x, h);
      }
      for (let y = yStart; y < live.view.cy + halfH; y += step) {
        const s = screenFromWorld({ x: 0, y }, live.view, w, h);
        ctx.moveTo(0, s.y);
        ctx.lineTo(w, s.y);
      }
      ctx.stroke();

      ctx.strokeStyle = withAlpha(ink.fg, 0.2);
      ctx.beginPath();
      const origin = screenFromWorld({ x: 0, y: 0 }, live.view, w, h);
      if (origin.x >= 0 && origin.x <= w) {
        ctx.moveTo(origin.x, 0);
        ctx.lineTo(origin.x, h);
      }
      if (origin.y >= 0 && origin.y <= h) {
        ctx.moveTo(0, origin.y);
        ctx.lineTo(w, origin.y);
      }
      ctx.stroke();

      ctx.fillStyle = withAlpha(ink.fg, 0.42);
      ctx.font = '500 11px "IBM Plex Mono", ui-monospace, monospace';
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      for (let x = xStart; x < live.view.cx + live.view.extent; x += step) {
        if (Math.abs(x) < step * 0.2) continue;
        const s = screenFromWorld({ x, y: 0 }, live.view, w, h);
        if (s.x < 28 || s.x > w - 36) continue;
        const label = Number.isInteger(step) || step >= 1 ? String(Math.round(x * 1000) / 1000) : x.toFixed(1);
        ctx.fillText(label, s.x + 4, Math.min(h - 18, Math.max(4, origin.y + 4)));
      }
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      for (let y = yStart; y < live.view.cy + halfH; y += step) {
        if (Math.abs(y) < step * 0.2) continue;
        const s = screenFromWorld({ x: 0, y }, live.view, w, h);
        if (s.y < 22 || s.y > h - 22) continue;
        const label = Number.isInteger(step) || step >= 1 ? String(Math.round(y * 1000) / 1000) : y.toFixed(1);
        ctx.fillText(label, Math.min(w - 8, Math.max(36, origin.x - 6)), s.y);
      }

      const sig = `${live.fieldKey}|${live.motion}|${live.view.cx.toFixed(2)}|${live.view.cy.toFixed(2)}|${live.view.extent.toFixed(2)}|${Math.round(w)}|${Math.round(h)}`;
      if (sig !== lineSig && (lineSig === "" || now - lastLineBuild > 90)) {
        lines = buildLines(live, w, h, refMag);
        lineSig = sig;
        lastLineBuild = now;
      }

      const pKey = `${live.fieldKey}|${live.motion}`;
      const targetCount = live.motion === "lines" ? 0 : live.motion === "both" ? (w < 560 ? 70 : 110) : w < 560 ? 140 : 210;
      if (pKey !== particleKey || particles.length !== targetCount) {
        particles = Array.from({ length: targetCount }, () => spawnParticle(live.view, w, h));
        particleKey = pKey;
      }

      ctx.strokeStyle = withAlpha(ink.fg, 0.28);
      ctx.lineWidth = 1.15;
      for (const line of lines) {
        let prev: Pt | null = null;
        ctx.beginPath();
        for (const p of line.pts) {
          const s = screenFromWorld(p, live.view, w, h);
          if (!prev) {
            ctx.moveTo(s.x, s.y);
            prev = s;
            continue;
          }
          if (Math.hypot(s.x - prev.x, s.y - prev.y) > 40) {
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(s.x, s.y);
          } else {
            ctx.lineTo(s.x, s.y);
          }
          prev = s;
        }
        ctx.stroke();
      }

      if (live.playing) {
        const travel = live.view.extent * 0.42 * live.speed * dtFrame;
        for (const line of lines) {
          for (let r = 0; r < line.riders.length; r++) {
            line.riders[r] = (line.riders[r] ?? 0) + travel;
          }
        }
        const baseDt = (dtFrame * live.view.extent * 0.7 * live.speed) / refMag;
        for (const particle of particles) {
          const v0 = fieldAt(live.vx, live.vy, particle.x, particle.y);
          const mag = v0 ? Math.hypot(v0.x, v0.y) : 0;
          let dt = baseDt;
          if (v0 && mag * dt > live.view.extent * 0.06) dt = (live.view.extent * 0.06) / mag;
          if (!v0 || mag < refMag * 0.015) {
            particle.stuck += 1;
          } else {
            particle.stuck = 0;
            const midX = particle.x + v0.x * dt * 0.5;
            const midY = particle.y + v0.y * dt * 0.5;
            const v1 = fieldAt(live.vx, live.vy, midX, midY) ?? v0;
            particle.x += v1.x * dt;
            particle.y += v1.y * dt;
          }
          particle.trail.push({ x: particle.x, y: particle.y });
          if (particle.trail.length > 18) particle.trail.shift();
          const outside =
            Math.abs(particle.x - live.view.cx) > live.view.extent * 1.05 ||
            Math.abs(particle.y - live.view.cy) > halfH * 1.05;
          if (outside || particle.stuck > 70 || Math.random() < 0.002) {
            const next = spawnParticle(live.view, w, h);
            particle.x = next.x;
            particle.y = next.y;
            particle.trail = [];
            particle.stuck = 0;
          }
        }
      }

      const cell = Math.min(w / cols, h / rows);
      const maxLen = cell * 0.34;
      for (const sampleArrow of samples) {
        const mag = Math.hypot(sampleArrow.v.x, sampleArrow.v.y);
        const t = 1 - Math.exp(-mag / refMag);
        const center = screenFromWorld(sampleArrow, live.view, w, h);
        if (mag < refMag * 0.04) {
          ctx.strokeStyle = withAlpha(ink.fg, 0.7);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(center.x, center.y, 2.6, 0, Math.PI * 2);
          ctx.stroke();
          continue;
        }
        const len = live.scaleArrows ? maxLen * Math.min(1, mag / refMag) : maxLen * (0.72 + 0.28 * t);
        const ux = sampleArrow.v.x / mag;
        const uy = -sampleArrow.v.y / mag;
        drawArrow(
          { x: center.x - ux * len * 0.5, y: center.y - uy * len * 0.5 },
          { x: center.x + ux * len * 0.5, y: center.y + uy * len * 0.5 },
          0.34 + 0.5 * t,
          1.05,
        );
      }

      for (const line of lines) {
        const span = Math.min(line.total * 0.12, live.view.extent * 0.22);
        for (const rider of line.riders) {
          const steps = 6;
          for (let s = 1; s <= steps; s++) {
            const a = pointAlong(line, rider - span + ((s - 1) / steps) * span);
            const b = pointAlong(line, rider - span + (s / steps) * span);
            const sa = screenFromWorld(a, live.view, w, h);
            const sb = screenFromWorld(b, live.view, w, h);
            if (Math.hypot(sa.x - sb.x, sa.y - sb.y) > 40) continue;
            ctx.strokeStyle = withAlpha(ink.fg, (s / steps) * 0.95);
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(sa.x, sa.y);
            ctx.lineTo(sb.x, sb.y);
            ctx.stroke();
          }
        }
      }

      for (const particle of particles) {
        for (let i = 1; i < particle.trail.length; i++) {
          const a = screenFromWorld(particle.trail[i - 1]!, live.view, w, h);
          const b = screenFromWorld(particle.trail[i]!, live.view, w, h);
          const t = i / (particle.trail.length - 1);
          ctx.strokeStyle = withAlpha(ink.fg, t * t * 0.55);
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        const head = screenFromWorld(particle, live.view, w, h);
        ctx.fillStyle = withAlpha(ink.fg, 0.95);
        ctx.beginPath();
        ctx.arc(head.x, head.y, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }

      if (insideRef.current && pointerRef.current) {
        const world = pointerRef.current;
        const v = fieldAt(live.vx, live.vy, world.x, world.y);
        const at = screenFromWorld(world, live.view, w, h);
        ctx.strokeStyle = withAlpha(ink.fg, 0.35);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(at.x, at.y, 11, 0, Math.PI * 2);
        ctx.stroke();
        if (v) {
          const mag = Math.hypot(v.x, v.y);
          if (mag > 1e-8) {
            const len = 42;
            drawArrow(
              at,
              { x: at.x + (v.x / mag) * len, y: at.y - (v.y / mag) * len },
              0.95,
              1.7,
            );
          }
        }
      }

      const vignette = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72);
      vignette.addColorStop(0, "rgba(0,0,0,0)");
      vignette.addColorStop(1, "rgba(0,0,0,0.22)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, w, h);

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener("wheel", onWheel);
    };
  }, []);

  const pointerRef = useRef<Pt | null>(null);
  const dragRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const sampleAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const viewNow = liveRef.current.view;
    const world = worldFromScreen(clientX - rect.left, clientY - rect.top, viewNow, rect.width, rect.height);
    pointerRef.current = world;
    insideRef.current = true;
    setSample(sampleField(liveRef.current.vx, liveRef.current.vy, world.x, world.y));
    setHint((current) => (current === "move" ? "pan" : current));
  };

  return (
    <div ref={wrapRef} className="plot-frame relative overflow-hidden rounded-xl border border-border bg-plot">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none"
        aria-label="Gráfico do campo de vetores. Arraste para mover. Passe por cima para ler o vetor."
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          dragRef.current = { x: event.clientX, y: event.clientY, moved: false };
          sampleAt(event.clientX, event.clientY);
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          if (drag) {
            const dx = event.clientX - drag.x;
            const dy = event.clientY - drag.y;
            if (!drag.moved && Math.hypot(dx, dy) < 4) {
              sampleAt(event.clientX, event.clientY);
              return;
            }
            drag.moved = true;
            drag.x = event.clientX;
            drag.y = event.clientY;
            const rect = event.currentTarget.getBoundingClientRect();
            const current = liveRef.current.view;
            const halfH = halfHeight(current, rect.width, rect.height);
            const next = {
              cx: current.cx - (dx / rect.width) * current.extent * 2,
              cy: current.cy + (dy / rect.height) * halfH * 2,
              extent: current.extent,
            };
            liveRef.current.view = next;
            liveRef.current.onView(next);
            setHint("done");
          }
          sampleAt(event.clientX, event.clientY);
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerLeave={() => {
          if (!dragRef.current) {
            insideRef.current = false;
            pointerRef.current = null;
          }
        }}
        onDoubleClick={() => {
          const next = { cx: 0, cy: 0, extent: liveRef.current.view.extent };
          liveRef.current.view = next;
          liveRef.current.onView(next);
        }}
      />
      <div className="pointer-events-none absolute top-3 left-3 max-w-56 rounded-lg border border-border bg-bg/90 px-3 py-2">
        <dl className="m-0 grid grid-cols-[auto_1fr_auto_1fr] gap-x-3 gap-y-1 font-mono text-xs tabular-nums">
          <dt className="text-faint">x</dt>
          <dd className="m-0">{fmt(sample.x)}</dd>
          <dt className="text-faint">y</dt>
          <dd className="m-0">{fmt(sample.y)}</dd>
          <dt className="text-faint">vx</dt>
          <dd className="m-0">{fmt(sample.vx)}</dd>
          <dt className="text-faint">vy</dt>
          <dd className="m-0">{fmt(sample.vy)}</dd>
          <dt className="text-faint">rapidez</dt>
          <dd className="m-0">{fmt(sample.speed)}</dd>
          <dt className="text-faint">rot</dt>
          <dd className="m-0">{fmt(sample.curl)}</dd>
          <dt className="text-faint">div</dt>
          <dd className="m-0 col-span-1">{fmt(sample.div)}</dd>
        </dl>
        <p className="mt-2 text-xs leading-snug text-pretty text-muted">{describeSample(sample)}</p>
        {stale ? <p className="mt-1 text-xs text-faint">Mostrando o último campo que deu certo.</p> : null}
      </div>
      {hint !== "done" ? (
        <p className="pointer-events-none absolute bottom-3 left-3 text-xs text-faint">
          {hint === "move"
            ? "Passe o dedo ou o mouse no campo"
            : finePointer
              ? "Arraste para mover · role para dar zoom"
              : "Arraste para mover"}
        </p>
      ) : null}
    </div>
  );
}
