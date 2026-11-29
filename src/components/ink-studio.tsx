import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { Cloud, Droplets, Eraser, Eye, EyeOff, Paintbrush, RotateCcw, RotateCw, Sparkles, Trash2 } from "lucide-react";
import type { EquationField } from "@/components/field-studio";
import { InkCanvas, type InkBase, type Tool } from "@/components/ink-canvas";
import { IconCorrenteza, IconFonte, IconRalo, IconRedemoinho } from "@/components/ink-icons";
import { Section, Slider } from "@/components/ui";
import { compileExpr } from "@/lib/field/expr";
import { PRESETS } from "@/lib/field/presets";
import { PIGMENTS, pigmentById, type Material, type PigmentId } from "@/lib/ink/pigments";
import { STAMP_LIMIT, newStamp, type Stamp } from "@/lib/ink/stamps";

/** O campo da água do tanque: parada (só as peças), um campo pronto ou a equação da outra aba. */
export type InkWater = { kind: "parada" } | { kind: "pronto"; id: string } | { kind: "equacao"; field: EquationField };

type ToolInfo = {
  id: Tool;
  nome: string;
  dica: string;
  Icon: ComponentType<{ className?: string }>;
};

const TOOLS: ToolInfo[] = [
  { id: "tinta", nome: "Tinta", dica: "Toque ou arraste na água para jogar tinta.", Icon: Paintbrush },
  {
    id: "redemoinho",
    nome: "Redemoinho",
    dica: "Toque na água para pôr um redemoinho. Arraste para mudar de lugar. Toque nele para trocar o giro.",
    Icon: IconRedemoinho,
  },
  {
    id: "ralo",
    nome: "Ralo",
    dica: "Puxa a água para dentro, girando, e engole a tinta.",
    Icon: IconRalo,
  },
  {
    id: "fonte",
    nome: "Fonte",
    dica: "Empurra a água para fora e solta a cor escolhida. Água faz uma fonte de água limpa.",
    Icon: IconFonte,
  },
  {
    id: "correnteza",
    nome: "Correnteza",
    dica: "Arraste na água para desenhar a seta. Puxe a ponta para mudar a direção.",
    Icon: IconCorrenteza,
  },
  {
    id: "borracha",
    nome: "Borracha",
    dica: "Passe nas peças para tirar e na tinta para limpar.",
    Icon: Eraser,
  },
];

const SIZES = [
  ["p", "Pequeno", 0.03],
  ["m", "Médio", 0.05],
  ["g", "Grande", 0.08],
] as const;

function startStamps(): Stamp[] {
  // Dois redemoinhos girando ao contrário: no meio a água sobe e mistura as cores.
  return [newStamp("redemoinho", 0.32, 0.5, 1, "amarelo"), newStamp("redemoinho", 0.68, 0.5, -1, "amarelo")];
}

export function InkStudio({
  playing,
  active,
  water,
  onWater,
}: {
  playing: boolean;
  active: boolean;
  water: InkWater;
  onWater: (water: InkWater) => void;
}) {
  const [tool, setTool] = useState<Tool>("tinta");
  const [material, setMaterial] = useState<Material>("tinta");
  const [pigmentId, setPigmentId] = useState<PigmentId>("amarelo");
  const [size, setSize] = useState<(typeof SIZES)[number][0]>("m");
  const [giro, setGiro] = useState<1 | -1>(1);
  const [speed, setSpeed] = useState(1);
  const [showArrows, setShowArrows] = useState(true);
  const [stamps, setStamps] = useState<Stamp[]>(startStamps);
  const [clearToken, setClearToken] = useState(0);
  const [hint, setHint] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef(0);

  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  const pigment = pigmentById(pigmentId);
  const brush = SIZES.find(([id]) => id === size)?.[2] ?? 0.05;
  const toolInfo = TOOLS.find((item) => item.id === tool)!;
  const gas = material === "gas";

  const base = useMemo<InkBase | null>(() => {
    if (water.kind === "parada") return null;
    if (water.kind === "equacao") {
      const f = water.field;
      return { vx: f.vx, vy: f.vy, key: `equacao|${f.key}`, view: f.view };
    }
    const preset = PRESETS.find((item) => item.id === water.id);
    if (!preset) return null;
    const vx = compileExpr(preset.vx);
    const vy = compileExpr(preset.vy);
    if (!vx.ok || !vy.ok) return null;
    return { vx: vx.fn, vy: vy.fn, key: `pronto|${preset.id}`, view: { cx: 0, cy: 0, extent: preset.extent } };
  }, [water]);

  const waterText =
    water.kind === "parada"
      ? "A água está parada: só as peças mexem nela."
      : water.kind === "pronto"
        ? (PRESETS.find((item) => item.id === water.id)?.blurb ?? "")
        : water.field.name
          ? `A água segue o campo ${water.field.name} da aba Equações.`
          : "A água segue a sua equação da aba Equações.";

  const showNotice = (text: string) => {
    setNotice(text);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2600);
  };

  const toolLabel = (item: ToolInfo) => (item.id === "tinta" && gas ? "Gás" : item.nome);
  const toolTip =
    tool === "tinta" && gas ? "Toque ou arraste na água para soltar gás colorido." : toolInfo.dica;

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <div className="plot-wrap flex min-h-0 min-w-0 flex-col p-3 lg:flex-1 lg:p-4">
        <div className="plot-frame relative overflow-hidden rounded-xl border border-border bg-plot">
          <InkCanvas
            active={active}
            playing={playing}
            material={material}
            tool={tool}
            pigment={pigment}
            brush={brush}
            giro={giro}
            speed={speed}
            showArrows={showArrows}
            stamps={stamps}
            onStamps={setStamps}
            base={base}
            clearToken={clearToken}
            onInk={() => setHint(false)}
            onLimit={() => showNotice(`Já tem ${STAMP_LIMIT} peças. Use a borracha para tirar alguma.`)}
          />
          {hint ? (
            <p
              className={
                gas
                  ? "pointer-events-none absolute bottom-3 left-3 rounded-md bg-bg/80 px-2 py-1 text-xs text-fg"
                  : "pointer-events-none absolute bottom-3 left-3 rounded-md bg-white/80 px-2 py-1 text-xs text-[#1d2433]"
              }
            >
              {gas ? "Toque na água para soltar gás" : "Toque na água para jogar tinta"}
            </p>
          ) : null}
          <p
            aria-live="polite"
            className={
              notice
                ? "pointer-events-none absolute top-3 right-3 left-3 rounded-lg border border-border bg-bg/90 px-3 py-2 text-sm text-fg"
                : "sr-only"
            }
          >
            {notice ?? ""}
          </p>
        </div>
      </div>

      <aside className="flex min-w-0 flex-col gap-6 border-t border-border px-4 py-5 lg:w-96 lg:shrink-0 lg:overflow-y-auto lg:border-t-0 lg:border-l">
        <Section title="Ferramentas">
          <div className="grid grid-cols-3 gap-2">
            {TOOLS.map((item) => {
              const selected = item.id === tool;
              const Icon = item.id === "tinta" && gas ? Cloud : item.Icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-ferramenta={item.id}
                  aria-pressed={selected}
                  className={
                    selected
                      ? "flex h-14 flex-col items-center justify-center gap-1 rounded-lg bg-accent text-xs font-medium text-accent-fg"
                      : "flex h-14 flex-col items-center justify-center gap-1 rounded-lg border border-border bg-surface text-xs text-fg"
                  }
                  onClick={() => setTool(item.id)}
                >
                  <Icon className="size-5" />
                  {toolLabel(item)}
                </button>
              );
            })}
          </div>

          {tool === "tinta" || tool === "fonte" ? (
            <div className="flex flex-col gap-3">
              <div role="radiogroup" aria-label="Cor" className="flex flex-wrap gap-2">
                {PIGMENTS.map((p) => {
                  const selected = p.id === pigmentId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={p.nome}
                      title={p.nome}
                      data-cor={p.id}
                      className={
                        selected
                          ? "flex size-11 items-center justify-center rounded-full ring-2 ring-fg ring-offset-2 ring-offset-bg"
                          : "flex size-11 items-center justify-center rounded-full border border-border"
                      }
                      style={{ background: gas ? p.glowSwatch : p.swatch }}
                      onClick={() => setPigmentId(p.id)}
                    >
                      {p.agua ? <Droplets className={gas ? "size-5 text-[#9fd3ff]" : "size-5 text-[#2b6f95]"} aria-hidden /> : null}
                    </button>
                  );
                })}
              </div>
              <p className="text-sm text-muted">
                {pigment.agua
                  ? tool === "fonte"
                    ? "Fonte de água limpa: lava a cor em volta."
                    : "Água limpa: dilui a cor onde passar."
                  : `${pigment.nome}${gas ? ": cores de gás somam luz." : ": tintas misturadas viram outra cor."}`}
              </p>
              {tool === "tinta" ? (
                <div role="radiogroup" aria-label="Tamanho" className="grid grid-cols-3 gap-1 rounded-lg bg-surface p-1">
                  {SIZES.map(([id, label, r]) => {
                    const selected = id === size;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        data-tamanho={id}
                        className={
                          selected
                            ? "flex h-10 items-center justify-center gap-2 rounded-md bg-accent text-sm font-medium text-accent-fg"
                            : "flex h-10 items-center justify-center gap-2 rounded-md text-sm text-muted"
                        }
                        onClick={() => setSize(id)}
                      >
                        <span
                          aria-hidden
                          className="inline-block rounded-full bg-current"
                          style={{ width: `${r * 160}px`, height: `${r * 160}px` }}
                        />
                        {label}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}

          {tool === "redemoinho" || tool === "ralo" ? (
            <div role="radiogroup" aria-label="Giro" className="grid grid-cols-2 gap-1 rounded-lg bg-surface p-1">
              {(
                [
                  [1, "Anti-horário", "anti-horario", RotateCcw],
                  [-1, "Horário", "horario", RotateCw],
                ] as const
              ).map(([value, label, dataName, Icon]) => {
                const selected = giro === value;
                return (
                  <button
                    key={dataName}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    data-giro={dataName}
                    className={
                      selected
                        ? "flex h-10 items-center justify-center gap-2 rounded-md bg-accent text-sm font-medium text-accent-fg"
                        : "flex h-10 items-center justify-center gap-2 rounded-md text-sm text-muted"
                    }
                    onClick={() => setGiro(value)}
                  >
                    <Icon className="size-4" aria-hidden />
                    {label}
                  </button>
                );
              })}
            </div>
          ) : null}

          <p className="text-sm leading-normal text-pretty text-muted">{toolTip}</p>
        </Section>

        <Section title="Tinta ou gás?">
          <div role="radiogroup" aria-label="Tinta ou gás" className="grid grid-cols-2 gap-1 rounded-lg bg-surface p-1">
            {(
              [
                ["tinta", "Tinta", Droplets],
                ["gas", "Gás", Cloud],
              ] as const
            ).map(([id, label, Icon]) => {
              const selected = material === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-material={id}
                  className={
                    selected
                      ? "flex h-11 items-center justify-center gap-2 rounded-md bg-accent text-sm font-medium text-accent-fg"
                      : "flex h-11 items-center justify-center gap-2 rounded-md text-sm text-muted"
                  }
                  onClick={() => {
                    if (id === material) return;
                    setMaterial(id);
                    setHint(true);
                  }}
                >
                  <Icon className="size-4" aria-hidden />
                  {label}
                </button>
              );
            })}
          </div>
          <p className="text-xs leading-normal text-pretty text-faint">
            {gas
              ? "Gás é luz: vermelho com verde dá amarelo, e tudo junto fica branco. Ele se espalha e some aos poucos."
              : "Tinta é como na escola: amarelo com azul dá verde, vermelho com amarelo dá laranja."}{" "}
            Trocar limpa o tanque.
          </p>
        </Section>

        <Section title="Água">
          <div className="flex min-w-0 gap-2 overflow-x-auto pb-1">
            <WaterChip id="parada" label="Parada" selected={water.kind === "parada"} onClick={() => onWater({ kind: "parada" })} />
            {PRESETS.map((preset) => (
              <WaterChip
                key={preset.id}
                id={preset.id}
                label={preset.name}
                selected={water.kind === "pronto" && water.id === preset.id}
                onClick={() => onWater({ kind: "pronto", id: preset.id })}
              />
            ))}
            {water.kind === "equacao" ? <WaterChip id="equacao" label="Equação" selected onClick={() => undefined} /> : null}
          </div>
          <p className="text-sm text-pretty text-muted">{waterText}</p>
        </Section>

        <Section title="Tanque">
          <Slider
            id="tinta-velocidade"
            label="Velocidade"
            min={0.25}
            max={2.5}
            step={0.05}
            value={speed}
            display={`${speed.toFixed(2)}×`}
            onChange={setSpeed}
          />
          <button
            id="btn-setas"
            type="button"
            aria-pressed={showArrows}
            className="flex h-11 items-center justify-between rounded-lg border border-border px-3 text-sm"
            onClick={() => setShowArrows((value) => !value)}
          >
            <span className="inline-flex items-center gap-2">
              {showArrows ? <Eye className="size-4" aria-hidden /> : <EyeOff className="size-4" aria-hidden />}
              Setas do campo
            </span>
            <span className={showArrows ? "text-fg" : "text-faint"}>{showArrows ? "Aparecendo" : "Escondidas"}</span>
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              id="btn-limpar-tinta"
              type="button"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm"
              onClick={() => setClearToken((n) => n + 1)}
            >
              <Sparkles className="size-4" aria-hidden />
              {gas ? "Limpar gás" : "Limpar tinta"}
            </button>
            <button
              id="btn-tirar-pecas"
              type="button"
              disabled={stamps.length === 0}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm disabled:opacity-40"
              onClick={() => setStamps([])}
            >
              <Trash2 className="size-4" aria-hidden />
              Tirar peças
            </button>
          </div>
          <p className="text-xs leading-normal text-faint">
            As setas mostram para onde a água vai. A tinta não tem vontade própria: ela só vai aonde a água leva.
          </p>
        </Section>
      </aside>
    </div>
  );
}

function WaterChip({
  id,
  label,
  selected,
  onClick,
}: {
  id: string;
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-agua={id}
      aria-pressed={selected}
      className={
        selected
          ? "h-11 shrink-0 rounded-full bg-accent px-4 text-sm font-medium text-accent-fg"
          : "h-11 shrink-0 rounded-full border border-border bg-surface px-4 text-sm text-fg"
      }
      onClick={onClick}
    >
      {label}
    </button>
  );
}
