import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { FieldCanvas, type MotionMode, type View } from "@/components/field-canvas";
import { compileExpr, type FieldFn } from "@/lib/field/expr";
import { PRESETS, matchingPreset, type Preset } from "@/lib/field/presets";

const CHIPS = ["x", "y", "sin(", "cos(", "pi", "^"] as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-medium text-muted">{title}</h2>
      {children}
    </section>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="flex items-baseline justify-between gap-3 text-sm">
        <span>{label}</span>
        <span className="font-mono text-xs text-muted tabular-nums">{display}</span>
      </span>
      <input
        className="range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function insertAt(
  input: HTMLInputElement | null,
  value: string,
  chunk: string,
  setValue: (next: string) => void,
) {
  if (!input) {
    setValue(value + chunk);
    return;
  }
  const start = input.selectionStart ?? value.length;
  const end = input.selectionEnd ?? value.length;
  const next = value.slice(0, start) + chunk + value.slice(end);
  setValue(next);
  requestAnimationFrame(() => {
    input.focus();
    const caret = start + chunk.length;
    input.setSelectionRange(caret, caret);
  });
}

export function FieldStudio() {
  const initial = PRESETS[0]!;
  const initialVx = compileExpr(initial.vx);
  const initialVy = compileExpr(initial.vy);
  const [vxText, setVxText] = useState(initial.vx);
  const [vyText, setVyText] = useState(initial.vy);
  const [vxError, setVxError] = useState<string | null>(null);
  const [vyError, setVyError] = useState<string | null>(null);
  const [presetId, setPresetId] = useState<string | null>(initial.id);
  const [committed, setCommitted] = useState<{ vx: FieldFn; vy: FieldFn; key: string }>(() => ({
    vx: initialVx.ok ? initialVx.fn : () => 0,
    vy: initialVy.ok ? initialVy.fn : () => 0,
    key: `${initial.vx}\n${initial.vy}`,
  }));
  const [density, setDensity] = useState(12);
  const [motion, setMotion] = useState<MotionMode>("lines");
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [scaleArrows, setScaleArrows] = useState(false);
  const [view, setView] = useState<View>({ cx: 0, cy: 0, extent: initial.extent });
  const [focusSide, setFocusSide] = useState<"x" | "y">("x");
  const vxRef = useRef<HTMLInputElement>(null);
  const vyRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const nextVx = compileExpr(vxText);
      const nextVy = compileExpr(vyText);
      setVxError(nextVx.ok ? null : nextVx.error);
      setVyError(nextVy.ok ? null : nextVy.error);
      if (nextVx.ok && nextVy.ok) {
        const key = `${vxText}\n${vyText}`;
        setCommitted((current) => (current.key === key ? current : { vx: nextVx.fn, vy: nextVy.fn, key }));
      }
    }, 140);
    return () => window.clearTimeout(timer);
  }, [vxText, vyText]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) setPlaying(false);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (event.code === "Space") {
        event.preventDefault();
        setPlaying((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const applyPreset = (preset: Preset) => {
    setVxText(preset.vx);
    setVyText(preset.vy);
    setPresetId(preset.id);
    setVxError(null);
    setVyError(null);
    const nextVx = compileExpr(preset.vx);
    const nextVy = compileExpr(preset.vy);
    if (nextVx.ok && nextVy.ok) {
      setCommitted({ vx: nextVx.fn, vy: nextVy.fn, key: `${preset.vx}\n${preset.vy}` });
    }
    setView({ cx: 0, cy: 0, extent: preset.extent });
  };

  const editVx = (value: string) => {
    setVxText(value);
    setPresetId(matchingPreset(value, vyText));
  };

  const editVy = (value: string) => {
    setVyText(value);
    setPresetId(matchingPreset(vxText, value));
  };

  const active = PRESETS.find((preset) => preset.id === presetId) ?? null;
  const stale = vxError !== null || vyError !== null;

  return (
    <div className="shell flex min-h-dvh flex-col overflow-x-hidden bg-bg text-fg lg:h-dvh lg:overflow-hidden">
      <header className="topbar sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-border bg-bg px-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl leading-none font-medium tracking-tight text-balance">Quiver</h1>
          <p className="mt-1 text-xs text-muted">Edit the field. Watch it move.</p>
        </div>
        <button
          type="button"
          className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-accent px-3 text-sm font-medium text-accent-fg active:scale-[0.98]"
          aria-pressed={playing}
          onClick={() => setPlaying((value) => !value)}
        >
          {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
          <span>{playing ? "Pause" : "Play"}</span>
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="flex min-h-0 min-w-0 flex-col p-3 lg:flex-1 lg:p-4">
          <FieldCanvas
            vx={committed.vx}
            vy={committed.vy}
            fieldKey={committed.key}
            playing={playing}
            density={density}
            motion={motion}
            speed={speed}
            scaleArrows={scaleArrows}
            view={view}
            onView={setView}
            stale={stale}
          />
        </div>

        <aside className="flex min-w-0 flex-col gap-6 border-t border-border px-4 py-5 lg:w-96 lg:shrink-0 lg:overflow-y-auto lg:border-t-0 lg:border-l">
          <Section title="Field">
            <p className="text-sm leading-normal text-pretty text-muted">
              ẋ and ẏ say which way a point at (x, y) moves.
            </p>
            <EquationRow
              id="field-vx"
              inputRef={vxRef}
              symbol="ẋ"
              hint="how x changes"
              value={vxText}
              error={vxError}
              onFocus={() => setFocusSide("x")}
              onChange={editVx}
            />
            <EquationRow
              id="field-vy"
              inputRef={vyRef}
              symbol="ẏ"
              hint="how y changes"
              value={vyText}
              error={vyError}
              onFocus={() => setFocusSide("y")}
              onChange={editVy}
            />
            <div className="flex min-w-0 gap-2 overflow-x-auto">
              {CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className="h-11 shrink-0 rounded-md border border-border bg-surface px-3 font-mono text-sm text-fg"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    if (focusSide === "y") insertAt(vyRef.current, vyText, chip, editVy);
                    else insertAt(vxRef.current, vxText, chip, editVx);
                  }}
                >
                  {chip}
                </button>
              ))}
            </div>
            <p className="text-xs leading-normal text-pretty text-faint">
              x, y, pi, e · + − * / ^ · sin cos tan sqrt abs exp log. 2x means 2*x.
            </p>
          </Section>

          <Section title="Presets">
            <div className="flex min-w-0 gap-2 overflow-x-auto pb-1">
              {PRESETS.map((preset) => {
                const selected = preset.id === presetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={selected}
                    className={
                      selected
                        ? "h-11 shrink-0 rounded-full bg-accent px-4 text-sm font-medium text-accent-fg"
                        : "h-11 shrink-0 rounded-full border border-border bg-surface px-4 text-sm text-fg"
                    }
                    onClick={() => applyPreset(preset)}
                  >
                    {preset.name}
                  </button>
                );
              })}
            </div>
            <p className="text-sm text-pretty text-muted">{active ? active.blurb : "Custom field."}</p>
          </Section>

          <Section title="Drawing">
            <Slider
              label="Arrow density"
              min={8}
              max={26}
              step={1}
              value={density}
              display={String(density)}
              onChange={setDensity}
            />
            <div role="radiogroup" aria-label="Motion" className="grid grid-cols-3 gap-1 rounded-lg bg-surface p-1">
              {(
                [
                  ["lines", "Lines"],
                  ["particles", "Particles"],
                  ["both", "Both"],
                ] as const
              ).map(([id, label]) => {
                const selected = motion === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={
                      selected
                        ? "h-10 rounded-md bg-accent text-sm font-medium text-accent-fg"
                        : "h-10 rounded-md text-sm text-muted"
                    }
                    onClick={() => setMotion(id)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <Slider
              label="Speed"
              min={0.2}
              max={2.4}
              step={0.05}
              value={speed}
              display={`${speed.toFixed(2)}×`}
              onChange={setSpeed}
            />
            <button
              type="button"
              aria-pressed={scaleArrows}
              className="flex h-11 items-center justify-between rounded-lg border border-border px-3 text-sm"
              onClick={() => setScaleArrows((value) => !value)}
            >
              <span>Length follows speed</span>
              <span className={scaleArrows ? "text-fg" : "text-faint"}>{scaleArrows ? "On" : "Off"}</span>
            </button>
          </Section>

          <Section title="View">
            <Slider
              label="Window"
              min={0.6}
              max={12}
              step={0.1}
              value={view.extent}
              display={view.extent.toFixed(1)}
              onChange={(extent) => setView((current) => ({ ...current, extent }))}
            />
            <button
              type="button"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm"
              onClick={() => setView({ cx: 0, cy: 0, extent: active?.extent ?? view.extent })}
            >
              <RotateCcw className="size-4" aria-hidden />
              Recenter
            </button>
            <p className="text-xs leading-normal text-faint">
              Brighter arrows are faster. A ring marks a place that barely moves. Curl above zero spins counterclockwise.
            </p>
          </Section>
        </aside>
      </div>
    </div>
  );
}

function EquationRow({
  id,
  inputRef,
  symbol,
  hint,
  value,
  error,
  onFocus,
  onChange,
}: {
  id: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  symbol: string;
  hint: string;
  value: string;
  error: string | null;
  onFocus: () => void;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="font-mono text-sm">
          {symbol} =
        </label>
        <span className="text-xs text-faint">{hint}</span>
      </div>
      <input
        id={id}
        ref={inputRef}
        value={value}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        maxLength={400}
        aria-invalid={error !== null}
        onFocus={onFocus}
        onChange={(event) => onChange(event.target.value)}
        className={
          error
            ? "h-11 w-full min-w-0 rounded-lg border border-danger bg-surface px-3 font-mono text-base text-fg outline-none"
            : "h-11 w-full min-w-0 rounded-lg border border-border bg-surface px-3 font-mono text-base text-fg outline-none focus:border-fg"
        }
      />
      {error ? <p className="text-xs text-danger">{error}</p> : null}
    </div>
  );
}
