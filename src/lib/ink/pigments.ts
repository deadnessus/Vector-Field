// Cores que dá para jogar na água.
//
// Na TINTA as cores se misturam como tinta de verdade (mistura subtrativa): cada tinta
// "come" uma parte da luz. Amarelo come o azul, azul come o vermelho; juntos sobra o
// verde. Isso é a lei de Beer-Lambert: cor = papel × e^(−absorção).
//
// No GÁS as cores são luz (mistura aditiva): vermelho + verde dá amarelo, e tudo junto
// fica branco.

export type Material = "tinta" | "gas";

export type Rgb = readonly [number, number, number];

export type PigmentId = "amarelo" | "vermelho" | "azul" | "rosa" | "verde" | "agua";

export type Pigment = {
  id: PigmentId;
  nome: string;
  /** Cor do botão na tinta (como a tinta pura aparece na água). */
  swatch: string;
  /** Cor do botão no gás. */
  glowSwatch: string;
  /** Tinta: quanto cada canal (vermelho, verde, azul) é absorvido por unidade. */
  absorb: Rgb;
  /** Gás: quanta luz (vermelho, verde, azul) cada unidade solta. */
  glow: Rgb;
  /** Água limpa: dilui o que encontra (e a fonte de água solta água limpa). */
  agua: boolean;
};

/** Fundo da tinta: água clara sobre fundo branco. */
export const PAPER: Rgb = [0.969, 0.957, 0.925];
/** Fundo do gás: quase preto. */
export const SMOKE: Rgb = [0.035, 0.039, 0.055];

/** Absorção que faz a tinta pura (1 unidade) ficar exatamente com a cor `color` no papel. */
function absorbFor(color: Rgb): Rgb {
  return [0, 1, 2].map((i) => Math.max(0, -Math.log(Math.max(0.02, color[i]! / PAPER[i]!)))) as unknown as Rgb;
}

/** Brilho que faz 1 unidade de gás aparecer com a cor `color` no fundo escuro. */
function glowFor(color: Rgb): Rgb {
  return [0, 1, 2].map((i) => -Math.log(1 - Math.min(0.95, Math.max(0, color[i]!)))) as unknown as Rgb;
}

function hex(color: Rgb): string {
  return `#${color
    .map((c) =>
      Math.round(Math.min(1, Math.max(0, c)) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

function pigment(id: PigmentId, nome: string, paint: Rgb, light: Rgb): Pigment {
  // A tinta não clareia a água: um canal mais claro que o fundo fica igual ao fundo.
  const shown = [0, 1, 2].map((i) => Math.min(paint[i]!, PAPER[i]!)) as unknown as Rgb;
  return { id, nome, swatch: hex(shown), glowSwatch: hex(light), absorb: absorbFor(paint), glow: glowFor(light), agua: false };
}

export const PIGMENTS: readonly Pigment[] = [
  pigment("amarelo", "Amarelo", [0.99, 0.8, 0.1], [0.98, 0.85, 0.18]),
  pigment("vermelho", "Vermelho", [0.85, 0.11, 0.13], [0.95, 0.22, 0.16]),
  pigment("azul", "Azul", [0.09, 0.33, 0.8], [0.3, 0.62, 0.98]),
  pigment("rosa", "Rosa", [0.92, 0.22, 0.6], [0.95, 0.3, 0.75]),
  pigment("verde", "Verde", [0.12, 0.6, 0.3], [0.25, 0.95, 0.4]),
  {
    id: "agua",
    nome: "Água",
    swatch: "#cfe8f5",
    glowSwatch: "#1b2230",
    absorb: [0, 0, 0],
    glow: [0, 0, 0],
    agua: true,
  },
];

export function pigmentById(id: PigmentId): Pigment {
  return PIGMENTS.find((p) => p.id === id) ?? PIGMENTS[0]!;
}

/** O vetor que a cor põe na grade: absorção na tinta, brilho no gás. */
export function pigmentVector(p: Pigment, material: Material): Rgb {
  return material === "tinta" ? p.absorb : p.glow;
}
