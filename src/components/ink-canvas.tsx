import { useEffect, useRef } from "react";
import type { View } from "@/components/field-canvas";
import type { FieldFn } from "@/lib/field/expr";
import { pigmentById, pigmentVector, type Material, type Pigment } from "@/lib/ink/pigments";
import { renderInk } from "@/lib/ink/render";
import { InkGrid, equationToGrid, gridSize } from "@/lib/ink/sim";
import {
  JET_MAX,
  JET_MIN,
  STAMP_LIMIT,
  emptyStampGrid,
  hitStamp,
  jetHead,
  newStamp,
  pulseOn,
  stampsToGrid,
  type Stamp,
  type StampGrid,
} from "@/lib/ink/stamps";

export type Tool = "tinta" | "redemoinho" | "ralo" | "fonte" | "correnteza" | "borracha";

/** Campo de uma equação usado como "água" do tanque (campo pronto ou aba Equações). */
export type InkBase = { vx: FieldFn; vy: FieldFn; key: string; view: View };

type Props = {
  active: boolean;
  playing: boolean;
  material: Material;
  tool: Tool;
  pigment: Pigment;
  /** Raio do pincel, em fração do lado menor do tanque. */
  brush: number;
  giro: 1 | -1;
  speed: number;
  showArrows: boolean;
  stamps: Stamp[];
  onStamps: (next: Stamp[]) => void;
  base: InkBase | null;
  /** Mudou → limpa a tinta. */
  clearToken: number;
  /** A criança jogou tinta pela primeira vez (some a dica). */
  onInk: () => void;
  /** Tentou pôr mais peças que o limite. */
  onLimit: () => void;
};

type Live = Props;

type Stroke =
  | { kind: "paint"; x: number; y: number }
  | { kind: "erase"; x: number; y: number }
  | { kind: "move"; id: number; offX: number; offY: number; downX: number; downY: number; moved: boolean; created: boolean }
  | { kind: "aim"; id: number; downX: number; downY: number; moved: boolean; created: boolean };

type Rgb3 = [number, number, number];

const TAU = Math.PI * 2;
/** Difusão em px²/s: a tinta quase não se espalha sozinha; o gás, mais. */
const DIFFUSION_PX = { tinta: 2, gas: 30 } as const;
/** O gás some aos poucos (por segundo). */
const FADE = { tinta: 0, gas: 0.03 } as const;
/** Se um quadro passar disso (ms), a grade engrossa um pouco (celular mais fraco). */
const SLOW_FRAME_MS = 9;

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function rgba(c: Rgb3, a: number) {
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

export function InkCanvas(props: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const liveRef = useRef<Live>(props);
  liveRef.current = props;
  const gridRef = useRef<InkGrid | null>(null);
  const sizeRef = useRef({ w: 1, h: 1 });
  const strokesRef = useRef(new Map<number, Stroke>());
  const hoverRef = useRef<{ x: number; y: number } | null>(null);
  const notifiedRef = useRef(false);

  // Trocar tinta ↔ gás limpa o tanque: a dica volta até a próxima tinta.
  useEffect(() => {
    notifiedRef.current = false;
  }, [props.material]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    const off = document.createElement("canvas");
    const offCtx = off.getContext("2d");
    if (!ctx || !offCtx) return;

    const size = { w: 1, h: 1, dpr: 1 };
    let image: ImageData | null = null;
    let disposed = false;
    let raf = 0;
    let last = performance.now();
    let t = 0;
    let seeded = false;
    let clearSeen = liveRef.current.clearToken;
    let materialSeen = liveRef.current.material;
    let baseKey = "";
    let baseU: Float32Array | null = null;
    let baseV: Float32Array | null = null;
    let stampGrid: StampGrid | null = null;
    let fieldStamps: Stamp[] | null = null;
    let fieldSig = "";
    // Qualidade: 1 = grade fina. Sobe (células maiores) se o aparelho não der conta.
    let coarse = 1;
    let costMs = 0;
    let frames = 0;

    const measure = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      size.w = Math.max(1, rect.width);
      size.h = Math.max(1, rect.height);
      size.dpr = dpr;
      sizeRef.current = { w: size.w, h: size.h };
      canvas.width = Math.round(size.w * dpr);
      canvas.height = Math.round(size.h * dpr);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(wrap);
    measure();

    const ensureGrid = (): InkGrid => {
      const { nx, ny } = gridSize(size.w, size.h, 60000 / (coarse * coarse), 2.5 * coarse);
      let grid = gridRef.current;
      if (!grid) {
        grid = new InkGrid(nx, ny);
        gridRef.current = grid;
      } else if (grid.nx !== nx || grid.ny !== ny) {
        grid.resize(nx, ny);
      }
      if (!image || image.width !== nx || image.height !== ny) {
        off.width = nx;
        off.height = ny;
        image = offCtx.createImageData(nx, ny);
        stampGrid = emptyStampGrid(nx * ny);
        baseU = null;
        baseV = null;
        baseKey = "";
        fieldSig = "";
      }
      return grid;
    };

    // Duas gotas para começar: o redemoinho mistura amarelo com azul e aparece verde.
    const seed = (grid: InkGrid, material: Material) => {
      const S = Math.min(size.w, size.h);
      const r = (0.06 * S * grid.nx) / size.w;
      const drops: [number, number, "amarelo" | "azul"][] = [
        [0.43, 0.68, "amarelo"],
        [0.57, 0.68, "azul"],
      ];
      for (const [fx, fy, id] of drops) {
        grid.deposit(fx * grid.nx - 0.5, fy * grid.ny - 0.5, r, pigmentVector(pigmentById(id), material), 1.2);
      }
    };

    const updateField = (grid: InkGrid, live: Live) => {
      const { w, h } = size;
      const n = grid.nx * grid.ny;
      const sig = `${grid.nx}x${grid.ny}|${Math.round(w)}x${Math.round(h)}|${live.material}`;
      const key = live.base ? `${live.base.key}|${live.base.view.cx}|${live.base.view.cy}|${live.base.view.extent}` : "";
      let changed = sig !== fieldSig;
      if (key !== baseKey || changed) {
        baseKey = key;
        if (live.base) {
          if (!baseU || baseU.length !== n) {
            baseU = new Float32Array(n);
            baseV = new Float32Array(n);
          }
          equationToGrid(live.base.vx, live.base.vy, live.base.view, w, h, grid.nx, grid.ny, baseU, baseV!);
        } else {
          baseU = null;
          baseV = null;
        }
        changed = true;
      }
      if (live.stamps !== fieldStamps) changed = true;
      if (!changed || !stampGrid) return;
      stampsToGrid(live.stamps, w, h, grid.nx, grid.ny, live.material, stampGrid);
      grid.setField(baseU, baseV, stampGrid, w / grid.nx, h / grid.ny);
      fieldStamps = live.stamps;
      fieldSig = sig;
    };

    const frame = (now: number) => {
      if (disposed) return;
      raf = requestAnimationFrame(frame);
      const live = liveRef.current;
      if (!live.active) {
        last = now;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { w, h, dpr } = size;
      const grid = ensureGrid();
      if (!seeded) {
        seed(grid, live.material);
        seeded = true;
      }
      if (live.clearToken !== clearSeen) {
        clearSeen = live.clearToken;
        grid.clear();
      }
      if (live.material !== materialSeen) {
        materialSeen = live.material;
        grid.clear();
      }
      updateField(grid, live);

      const work0 = performance.now();
      if (live.playing) {
        const sim = dt * live.speed;
        t += sim;
        const cell = (w / grid.nx) * (h / grid.ny);
        grid.step(sim, DIFFUSION_PX[live.material] / cell, FADE[live.material], pulseOn(t));
      }

      renderInk(grid, image!.data, live.material);
      costMs = costMs * 0.95 + (performance.now() - work0) * 0.05;
      frames++;
      if (live.playing && frames % 90 === 0 && costMs > SLOW_FRAME_MS && coarse < 2.2) {
        coarse *= 1.2;
        costMs = 0;
      }
      offCtx.putImageData(image!, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(off, 0, 0, w, h);

      const tinta = live.material === "tinta";
      const fg: Rgb3 = tinta ? [24, 30, 42] : [236, 240, 246];
      const halo: Rgb3 = tinta ? [247, 244, 236] : [9, 10, 14];
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      if (live.showArrows) drawArrows(ctx, grid, w, h, fg);
      for (const s of live.stamps) drawStamp(ctx, s, w, h, t, fg, halo, tinta);

      const hover = hoverRef.current;
      if (hover && strokesRef.current.size === 0 && (live.tool === "tinta" || live.tool === "borracha")) {
        const S = Math.min(w, h);
        const r = live.brush * S * (live.tool === "borracha" ? 1.6 : 1);
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = rgba(fg, 0.55);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(hover.x, hover.y, r, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  // ----- toque e mouse -----

  const local = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const setStamps = (next: Stamp[]) => {
    liveRef.current = { ...liveRef.current, stamps: next };
    liveRef.current.onStamps(next);
  };

  const toCells = (grid: InkGrid, x: number, y: number) => {
    const { w, h } = sizeRef.current;
    return { cx: (x / w) * grid.nx - 0.5, cy: (y / h) * grid.ny - 0.5, scale: grid.nx / w };
  };

  const brushPx = () => {
    const { w, h } = sizeRef.current;
    return liveRef.current.brush * Math.min(w, h);
  };

  const paint = (x: number, y: number, amount: number) => {
    const grid = gridRef.current;
    if (!grid) return;
    const live = liveRef.current;
    const { cx, cy, scale } = toCells(grid, x, y);
    const r = brushPx() * scale;
    if (live.pigment.agua) grid.wash(cx, cy, r * 1.3, 0.6);
    else grid.deposit(cx, cy, r, pigmentVector(live.pigment, live.material), amount);
    if (!notifiedRef.current) {
      notifiedRef.current = true;
      live.onInk();
    }
  };

  const paintLine = (x0: number, y0: number, x1: number, y1: number) => {
    const step = Math.max(1.5, brushPx() * 0.4);
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(dist / step));
    for (let i = 1; i <= n; i++) paint(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, 0.3);
  };

  const erase = (x: number, y: number) => {
    const grid = gridRef.current;
    const { w, h } = sizeRef.current;
    if (grid) {
      const { cx, cy, scale } = toCells(grid, x, y);
      grid.wash(cx, cy, brushPx() * 1.6 * scale, 0.7);
    }
    const stamps = liveRef.current.stamps;
    const hit = hitStamp(stamps, x, y, w, h);
    if (hit) setStamps(stamps.filter((s) => s.id !== hit.id));
  };

  const eraseLine = (x0: number, y0: number, x1: number, y1: number) => {
    const step = Math.max(2, brushPx() * 0.6);
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let i = 1; i <= n; i++) erase(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n);
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const live = liveRef.current;
    const { x, y } = local(event);
    const { w, h } = sizeRef.current;
    event.currentTarget.setPointerCapture(event.pointerId);
    hoverRef.current = null;
    const strokes = strokesRef.current;

    if (live.tool === "tinta") {
      paint(x, y, 1.25);
      strokes.set(event.pointerId, { kind: "paint", x, y });
      return;
    }
    if (live.tool === "borracha") {
      erase(x, y);
      strokes.set(event.pointerId, { kind: "erase", x, y });
      return;
    }

    const hit = hitStamp(live.stamps, x, y, w, h);
    if (hit) {
      const s = live.stamps.find((item) => item.id === hit.id)!;
      if (hit.part === "ponta") {
        strokes.set(event.pointerId, { kind: "aim", id: s.id, downX: x, downY: y, moved: false, created: false });
      } else {
        strokes.set(event.pointerId, {
          kind: "move",
          id: s.id,
          offX: x - s.x * w,
          offY: y - s.y * h,
          downX: x,
          downY: y,
          moved: false,
          created: false,
        });
      }
      return;
    }

    if (live.stamps.length >= STAMP_LIMIT) {
      live.onLimit();
      return;
    }
    const s = newStamp(live.tool, clamp(x / w, 0.02, 0.98), clamp(y / h, 0.02, 0.98), live.giro, live.pigment.id);
    setStamps([...live.stamps, s]);
    if (live.tool === "correnteza") {
      strokes.set(event.pointerId, { kind: "aim", id: s.id, downX: x, downY: y, moved: false, created: true });
    } else {
      strokes.set(event.pointerId, {
        kind: "move",
        id: s.id,
        offX: 0,
        offY: 0,
        downX: x,
        downY: y,
        moved: false,
        created: true,
      });
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = local(event);
    const stroke = strokesRef.current.get(event.pointerId);
    if (!stroke) {
      hoverRef.current = event.pointerType === "mouse" ? { x, y } : null;
      return;
    }
    const { w, h } = sizeRef.current;
    if (stroke.kind === "paint") {
      paintLine(stroke.x, stroke.y, x, y);
      stroke.x = x;
      stroke.y = y;
      return;
    }
    if (stroke.kind === "erase") {
      eraseLine(stroke.x, stroke.y, x, y);
      stroke.x = x;
      stroke.y = y;
      return;
    }
    if (!stroke.moved && Math.hypot(x - stroke.downX, y - stroke.downY) < 7) return;
    stroke.moved = true;
    const stamps = liveRef.current.stamps;
    const s = stamps.find((item) => item.id === stroke.id);
    if (!s) return;
    let next: Stamp;
    if (stroke.kind === "move") {
      next = { ...s, x: clamp((x - stroke.offX) / w, 0.02, 0.98), y: clamp((y - stroke.offY) / h, 0.02, 0.98) };
    } else {
      const S = Math.min(w, h);
      const dx = x - s.x * w;
      const dy = y - s.y * h;
      const dist = Math.hypot(dx, dy);
      if (dist < 12) return;
      next = { ...s, ang: Math.atan2(dy, dx), len: clamp(dist / S, JET_MIN, JET_MAX) };
    }
    setStamps(stamps.map((item) => (item.id === s.id ? next : item)));
  };

  const onPointerEnd = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const stroke = strokesRef.current.get(event.pointerId);
    strokesRef.current.delete(event.pointerId);
    if (!stroke || stroke.kind === "paint" || stroke.kind === "erase") return;
    if (stroke.moved || stroke.created) return;
    // Toque rápido numa peça (sem arrastar): redemoinho e ralo trocam o giro,
    // fonte passa a soltar a cor escolhida.
    const live = liveRef.current;
    const s = live.stamps.find((item) => item.id === stroke.id);
    if (!s || s.kind !== live.tool) return;
    if (s.kind === "redemoinho" || s.kind === "ralo") {
      setStamps(live.stamps.map((item) => (item.id === s.id ? { ...s, giro: s.giro === 1 ? -1 : 1 } : item)));
    } else if (s.kind === "fonte" && s.cor !== live.pigment.id) {
      setStamps(live.stamps.map((item) => (item.id === s.id ? { ...s, cor: live.pigment.id } : item)));
    }
  };

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none select-none"
        aria-label="Tanque de água. Toque para jogar tinta ou ponha peças com as ferramentas."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") hoverRef.current = null;
        }}
        onContextMenu={(event) => event.preventDefault()}
      />
    </div>
  );
}

// ----- desenho das setas e das peças -----

function drawArrows(ctx: CanvasRenderingContext2D, grid: InkGrid, w: number, h: number, fg: Rgb3) {
  const S = Math.min(w, h);
  const step = clamp(S / 9, 30, 56);
  const cols = Math.max(2, Math.round(w / step));
  const rows = Math.max(2, Math.round(h / step));
  const cw = w / grid.nx;
  const ch = h / grid.ny;
  const ref = 0.22 * S;
  ctx.strokeStyle = rgba(fg, 0.42);
  ctx.fillStyle = rgba(fg, 0.42);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = ((i + 0.5) / cols) * w;
      const y = ((j + 0.5) / rows) * h;
      const [cu, cv] = grid.velocityAt((x / w) * grid.nx - 0.5, (y / h) * grid.ny - 0.5);
      const vx = cu * cw;
      const vy = cv * ch;
      const mag = Math.hypot(vx, vy);
      if (mag < 0.012 * S) continue;
      const k = 1 - Math.exp(-mag / ref);
      const len = Math.min(w / cols, h / rows) * 0.46 * (0.45 + 0.55 * k);
      const ux = vx / mag;
      const uy = vy / mag;
      const ax = x - (ux * len) / 2;
      const ay = y - (uy * len) / 2;
      const bx = x + (ux * len) / 2;
      const by = y + (uy * len) / 2;
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      const head = Math.min(5, len * 0.4);
      ctx.moveTo(bx - head * (ux * 0.9 - uy * 0.45), by - head * (uy * 0.9 + ux * 0.45));
      ctx.lineTo(bx, by);
      ctx.lineTo(bx - head * (ux * 0.9 + uy * 0.45), by - head * (uy * 0.9 - ux * 0.45));
    }
  }
  ctx.stroke();
}

function arrowHead(ctx: CanvasRenderingContext2D, x: number, y: number, ux: number, uy: number, size: number) {
  ctx.beginPath();
  ctx.moveTo(x + ux * size * 0.55, y + uy * size * 0.55);
  ctx.lineTo(x - ux * size * 0.45 - uy * size * 0.5, y - uy * size * 0.45 + ux * size * 0.5);
  ctx.lineTo(x - ux * size * 0.45 + uy * size * 0.5, y - uy * size * 0.45 - ux * size * 0.5);
  ctx.closePath();
  ctx.fill();
}

function drawStamp(
  ctx: CanvasRenderingContext2D,
  s: Stamp,
  w: number,
  h: number,
  t: number,
  fg: Rgb3,
  halo: Rgb3,
  tinta: boolean,
) {
  const cx = s.x * w;
  const cy = s.y * h;
  if (s.kind === "redemoinho") {
    const R = 15;
    ctx.fillStyle = rgba(halo, 0.6);
    ctx.beginPath();
    ctx.arc(cx, cy, R + 8, 0, TAU);
    ctx.fill();
    // Na tela, anti-horário é ângulo diminuindo.
    const dir = -s.giro;
    const phase = dir * t * 1.8;
    ctx.strokeStyle = rgba(fg, 0.95);
    ctx.fillStyle = rgba(fg, 0.95);
    ctx.lineWidth = 2.4;
    for (let n = 0; n < 3; n++) {
      const a0 = phase + (n * TAU) / 3;
      const a1 = a0 + dir * 1.45;
      ctx.beginPath();
      ctx.arc(cx, cy, R, a0, a1, dir < 0);
      ctx.stroke();
      arrowHead(ctx, cx + R * Math.cos(a1), cy + R * Math.sin(a1), -Math.sin(a1) * dir, Math.cos(a1) * dir, 9);
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 2.6, 0, TAU);
    ctx.fill();
    return;
  }
  if (s.kind === "ralo") {
    const R = 13;
    const dir = -s.giro;
    ctx.fillStyle = rgba(halo, 0.6);
    ctx.beginPath();
    ctx.arc(cx, cy, R + 9, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(fg, 0.7);
    ctx.lineWidth = 1.6;
    for (let n = 0; n < 2; n++) {
      const a0 = dir * t * 2.4 + n * Math.PI;
      ctx.beginPath();
      for (let k = 0; k <= 10; k++) {
        const f = k / 10;
        const a = a0 + dir * f * 2.2;
        const rr = R + 8 - f * 8;
        const px = cx + rr * Math.cos(a);
        const py = cy + rr * Math.sin(a);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.fillStyle = tinta ? "rgba(30,36,50,0.94)" : "rgba(2,3,6,0.96)";
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(fg, 0.95);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = "rgba(220,226,236,0.85)";
    ctx.lineWidth = 2;
    for (let n = 0; n < 3; n++) {
      const a = dir * t * 2.4 + (n * TAU) / 3;
      ctx.beginPath();
      ctx.moveTo(cx + 3.5 * Math.cos(a), cy + 3.5 * Math.sin(a));
      ctx.lineTo(cx + 9 * Math.cos(a), cy + 9 * Math.sin(a));
      ctx.stroke();
    }
    return;
  }
  if (s.kind === "fonte") {
    const pigment = pigmentById(s.cor);
    const color = pigment.agua ? (tinta ? "#8fc9e6" : "#9fd3ff") : tinta ? pigment.swatch : pigment.glowSwatch;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    for (let n = 0; n < 3; n++) {
      const f = (t * 0.8 + n / 3) % 1;
      ctx.globalAlpha = (1 - f) * 0.75;
      ctx.beginPath();
      ctx.arc(cx, cy, 12 + f * 22, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = rgba(halo, 0.7);
    ctx.beginPath();
    ctx.arc(cx, cy, 15, 0, TAU);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(fg, 0.9);
    ctx.lineWidth = 2;
    ctx.stroke();
    return;
  }
  // correnteza
  const head = jetHead(s, w, h);
  const ux = Math.cos(s.ang);
  const uy = Math.sin(s.ang);
  const L = Math.hypot(head.x - cx, head.y - cy);
  ctx.strokeStyle = rgba(halo, 0.6);
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(head.x, head.y);
  ctx.stroke();
  ctx.strokeStyle = rgba(fg, 0.92);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(head.x - ux * 8, head.y - uy * 8);
  ctx.stroke();
  ctx.fillStyle = rgba(fg, 0.95);
  arrowHead(ctx, head.x, head.y, ux, uy, 16);
  // Divisas andando no sentido da correnteza.
  ctx.strokeStyle = rgba(fg, 0.75);
  ctx.lineWidth = 2;
  const gap = 26;
  for (let d = (t * 60) % gap; d < L - 16; d += gap) {
    const px = cx + ux * d;
    const py = cy + uy * d;
    ctx.beginPath();
    ctx.moveTo(px - ux * 5 - uy * 6, py - uy * 5 + ux * 6);
    ctx.lineTo(px, py);
    ctx.lineTo(px - ux * 5 + uy * 6, py - uy * 5 - ux * 6);
    ctx.stroke();
  }
  ctx.fillStyle = rgba(fg, 0.95);
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = rgba(fg, 0.5);
  ctx.lineWidth = 1.5;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(head.x, head.y, 13, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
}
