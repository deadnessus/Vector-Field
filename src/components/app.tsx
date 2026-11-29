import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { FieldStudio } from "@/components/field-studio";
import { InkStudio, type InkWater } from "@/components/ink-studio";

type Tela = "misturar" | "equacoes";

const TELAS: { id: Tela; nome: string; frase: string }[] = [
  { id: "misturar", nome: "Misturar", frase: "Jogue tinta. Veja o campo misturar." },
  { id: "equacoes", nome: "Equações", frase: "Edite o campo. Veja ele se mexer." },
];

export function App() {
  const [tela, setTela] = useState<Tela>("misturar");
  const [playing, setPlaying] = useState<Record<Tela, boolean>>({ misturar: true, equacoes: true });
  const [water, setWater] = useState<InkWater>({ kind: "parada" });

  // Quem pede menos movimento no aparelho começa com tudo parado.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPlaying({ misturar: false, equacoes: false });
    }
  }, []);

  // No celular a criança troca de app o tempo todo: pausa quando a aba esconde.
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) setPlaying({ misturar: false, equacoes: false });
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // Espaço pausa e continua a tela aberta (menos quando se está escrevendo).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (event.code === "Space") {
        event.preventDefault();
        setPlaying((current) => ({ ...current, [tela]: !current[tela] }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tela]);

  const running = playing[tela];
  const frase = TELAS.find((item) => item.id === tela)?.frase ?? "";

  return (
    <div className="shell flex min-h-dvh flex-col overflow-x-clip bg-bg text-fg lg:h-dvh lg:overflow-hidden">
      <header className="topbar sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-bg px-4">
        <div className="min-w-0 shrink-0">
          <h1 className="font-display text-2xl leading-none font-medium tracking-tight">Quiver</h1>
          <p className="mt-1 hidden text-xs text-muted sm:block">{frase}</p>
        </div>
        <nav role="tablist" aria-label="Telas" className="ml-auto flex shrink-0 gap-1 rounded-lg bg-surface p-1">
          {TELAS.map((item) => {
            const selected = item.id === tela;
            return (
              <button
                key={item.id}
                id={`tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`tela-${item.id}`}
                className={
                  selected
                    ? "h-9 rounded-md bg-accent px-3 text-sm font-medium text-accent-fg"
                    : "h-9 rounded-md px-3 text-sm text-muted"
                }
                onClick={() => setTela(item.id)}
              >
                {item.nome}
              </button>
            );
          })}
        </nav>
        <button
          id="btn-pausar"
          type="button"
          aria-pressed={running}
          aria-label={running ? "Pausar" : "Continuar"}
          className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-accent px-3 text-sm font-medium text-accent-fg active:scale-[0.98]"
          onClick={() => setPlaying((current) => ({ ...current, [tela]: !current[tela] }))}
        >
          {running ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
          <span className="hidden sm:inline">{running ? "Pausar" : "Continuar"}</span>
        </button>
      </header>

      <div
        id="tela-misturar"
        role="tabpanel"
        aria-labelledby="tab-misturar"
        className={tela === "misturar" ? "flex min-h-0 flex-1 flex-col" : "hidden"}
      >
        <InkStudio playing={playing.misturar} active={tela === "misturar"} water={water} onWater={setWater} />
      </div>
      <div
        id="tela-equacoes"
        role="tabpanel"
        aria-labelledby="tab-equacoes"
        className={tela === "equacoes" ? "flex min-h-0 flex-1 flex-col" : "hidden"}
      >
        <FieldStudio
          playing={playing.equacoes}
          active={tela === "equacoes"}
          onMixInk={(field) => {
            setWater({ kind: "equacao", field });
            setTela("misturar");
          }}
        />
      </div>
    </div>
  );
}
