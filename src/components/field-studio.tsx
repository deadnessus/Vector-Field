import { useEffect, useRef, useState } from "react";
import { Droplets, RotateCcw } from "lucide-react";
import { FieldCanvas, type MotionMode, type View } from "@/components/field-canvas";
import { Section, Slider } from "@/components/ui";
import { compileExpr, type FieldFn } from "@/lib/field/expr";
import { PRESETS, matchingPreset, type Preset } from "@/lib/field/presets";

const CHIPS = ["x", "y", "sin(", "cos(", "pi", "^"] as const;

const MOTIONS = [
  ["lines", "Linhas", "linhas"],
  ["particles", "Partículas", "particulas"],
  ["both", "Os dois", "ambos"],
] as const;

/** O campo de equações que a aba Misturar pode usar como água. */
export type EquationField = {
  vx: FieldFn;
  vy: FieldFn;
  key: string;
  view: View;
  /** Nome do campo pronto, ou null quando a equação é da criança. */
  name: string | null;
};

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

export function FieldStudio({
  playing,
  active,
  onMixInk,
}: {
  playing: boolean;
  active: boolean;
  onMixInk: (field: EquationField) => void;
}) {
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

  const activePreset = PRESETS.find((preset) => preset.id === presetId) ?? null;
  const stale = vxError !== null || vyError !== null;

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <div className="plot-wrap flex min-h-0 min-w-0 flex-col p-3 lg:flex-1 lg:p-4">
        <FieldCanvas
          vx={committed.vx}
          vy={committed.vy}
          fieldKey={committed.key}
          playing={playing}
          active={active}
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
        <Section title="Campo">
          <p className="text-sm leading-normal text-pretty text-muted">
            ẋ e ẏ dizem para onde vai um ponto que está em (x, y).
          </p>
          <EquationRow
            id="field-vx"
            inputRef={vxRef}
            symbol="ẋ"
            hint="como x muda"
            value={vxText}
            error={vxError}
            onFocus={() => setFocusSide("x")}
            onChange={editVx}
          />
          <EquationRow
            id="field-vy"
            inputRef={vyRef}
            symbol="ẏ"
            hint="como y muda"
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
                data-atalho={chip}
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
            x, y, pi, e · + − * / ^ · sen cos tg sqrt abs exp log. 2x quer dizer 2*x.
          </p>
          <button
            id="eq-misturar-tinta"
            type="button"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm"
            onClick={() =>
              onMixInk({
                vx: committed.vx,
                vy: committed.vy,
                key: committed.key,
                view,
                name: activePreset?.name ?? null,
              })
            }
          >
            <Droplets className="size-4" aria-hidden />
            Misturar tinta neste campo
          </button>
        </Section>

        <Section title="Campos prontos">
          <div className="flex min-w-0 gap-2 overflow-x-auto pb-1">
            {PRESETS.map((preset) => {
              const selected = preset.id === presetId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-campo={preset.id}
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
          <p className="text-sm text-pretty text-muted">{activePreset ? activePreset.blurb : "Campo feito por você."}</p>
        </Section>

        <Section title="Desenho">
          <Slider
            id="eq-densidade"
            label="Quantidade de setas"
            min={8}
            max={26}
            step={1}
            value={density}
            display={String(density)}
            onChange={setDensity}
          />
          <div role="radiogroup" aria-label="Movimento" className="grid grid-cols-3 gap-1 rounded-lg bg-surface p-1">
            {MOTIONS.map(([id, label, dataName]) => {
              const selected = motion === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  data-movimento={dataName}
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
            id="eq-velocidade"
            label="Velocidade"
            min={0.2}
            max={2.4}
            step={0.05}
            value={speed}
            display={`${speed.toFixed(2)}×`}
            onChange={setSpeed}
          />
          <button
            id="eq-tamanho-segue-rapidez"
            type="button"
            aria-pressed={scaleArrows}
            className="flex h-11 items-center justify-between rounded-lg border border-border px-3 text-sm"
            onClick={() => setScaleArrows((value) => !value)}
          >
            <span>Seta maior onde é mais rápido</span>
            <span className={scaleArrows ? "text-fg" : "text-faint"}>{scaleArrows ? "Ligado" : "Desligado"}</span>
          </button>
        </Section>

        <Section title="Visão">
          <Slider
            id="eq-janela"
            label="Tamanho da janela"
            min={0.6}
            max={12}
            step={0.1}
            value={view.extent}
            display={view.extent.toFixed(1)}
            onChange={(extent) => setView((current) => ({ ...current, extent }))}
          />
          <button
            id="eq-voltar-centro"
            type="button"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm"
            onClick={() => setView({ cx: 0, cy: 0, extent: activePreset?.extent ?? view.extent })}
          >
            <RotateCcw className="size-4" aria-hidden />
            Voltar ao centro
          </button>
          <p className="text-xs leading-normal text-faint">
            Setas mais claras andam mais rápido. Um anel marca um lugar quase parado. Rot maior que zero gira no
            sentido anti-horário.
          </p>
        </Section>
      </aside>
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
