export type FieldFn = (x: number, y: number) => number;

export type CompileResult =
  | { ok: true; fn: FieldFn }
  | { ok: false; error: string };

type Node =
  | { k: "n"; v: number }
  | { k: "x" }
  | { k: "y" }
  | { k: "neg"; a: Node }
  | { k: "bin"; op: "+" | "-" | "*" | "/" | "^"; a: Node; b: Node }
  | { k: "call"; f: string; args: Node[] };

type Tok =
  | { k: "n"; v: number }
  | { k: "id"; v: string }
  | { k: "op"; v: "+" | "-" | "*" | "/" | "^" }
  | { k: "lp" }
  | { k: "rp" }
  | { k: "cm" };

// "sen" e "tg" são a escrita da escola no Brasil; valem o mesmo que sin e tan.
const ONE = new Set([
  "sin",
  "sen",
  "cos",
  "tan",
  "tg",
  "asin",
  "acos",
  "atan",
  "sqrt",
  "abs",
  "exp",
  "log",
  "ln",
  "sign",
  "floor",
  "ceil",
]);

const TWO = new Set(["atan2", "min", "max", "hypot", "pow"]);

function fail(message: string): never {
  throw new Error(message);
}

function tokenize(input: string): Tok[] {
  const s = input;
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (c === " " || c === "\n" || c === "\t" || c === "\r") {
      i++;
      continue;
    }
    if (c === "(") {
      out.push({ k: "lp" });
      i++;
      continue;
    }
    if (c === ")") {
      out.push({ k: "rp" });
      i++;
      continue;
    }
    if (c === ",") {
      out.push({ k: "cm" });
      i++;
      continue;
    }
    if (c === "*" && s[i + 1] === "*") {
      out.push({ k: "op", v: "^" });
      i += 2;
      continue;
    }
    if (c === "+" || c === "-" || c === "*" || c === "/" || c === "^") {
      out.push({ k: "op", v: c });
      i++;
      continue;
    }
    if (c === "×" || c === "·") {
      out.push({ k: "op", v: "*" });
      i++;
      continue;
    }
    if (c === "−" || c === "–") {
      out.push({ k: "op", v: "-" });
      i++;
      continue;
    }
    if (c === "π") {
      out.push({ k: "id", v: "pi" });
      i++;
      continue;
    }
    if (c === "τ") {
      out.push({ k: "id", v: "tau" });
      i++;
      continue;
    }
    if ((c >= "0" && c <= "9") || (c === "." && (s[i + 1] ?? "") >= "0" && (s[i + 1] ?? "") <= "9")) {
      let j = i + 1;
      while (j < s.length && (((s[j] ?? "") >= "0" && (s[j] ?? "") <= "9") || s[j] === ".")) j++;
      const raw = s.slice(i, j);
      if (raw.indexOf(".") !== raw.lastIndexOf(".")) fail("Esse número está estranho.");
      const v = Number(raw);
      if (!Number.isFinite(v)) fail("Esse número está estranho.");
      out.push({ k: "n", v });
      i = j;
      continue;
    }
    if ((c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || c === "_") {
      let j = i + 1;
      while (j < s.length) {
        const d = s[j]!;
        const word =
          (d >= "a" && d <= "z") ||
          (d >= "A" && d <= "Z") ||
          (d >= "0" && d <= "9") ||
          d === "_";
        if (!word) break;
        j++;
      }
      out.push({ k: "id", v: s.slice(i, j).toLowerCase() });
      i = j;
      continue;
    }
    fail(`Não entendi o “${c}”.`);
  }
  return out;
}

class Parser {
  private i = 0;
  private readonly toks: Tok[];

  constructor(toks: Tok[]) {
    this.toks = toks;
  }

  parse(): Node {
    if (this.toks.length === 0) fail("Escreva uma expressão com x e y.");
    const node = this.parseExpr();
    if (this.i < this.toks.length) fail("Sobraram símbolos no final.");
    return node;
  }

  private peek(): Tok | undefined {
    return this.toks[this.i];
  }

  private eat(): Tok | undefined {
    return this.toks[this.i++];
  }

  private parseExpr(): Node {
    let left = this.parseTerm();
    for (;;) {
      const t = this.peek();
      if (t?.k === "op" && (t.v === "+" || t.v === "-")) {
        this.eat();
        const right = this.parseTerm();
        left = { k: "bin", op: t.v, a: left, b: right };
        continue;
      }
      break;
    }
    return left;
  }

  private startsPrimary(t: Tok | undefined): boolean {
    return t?.k === "n" || t?.k === "id" || t?.k === "lp";
  }

  private parseTerm(): Node {
    let left = this.parseUnary();
    for (;;) {
      const t = this.peek();
      if (t?.k === "op" && (t.v === "*" || t.v === "/")) {
        this.eat();
        left = { k: "bin", op: t.v, a: left, b: this.parseUnary() };
        continue;
      }
      if (this.startsPrimary(t)) {
        left = { k: "bin", op: "*", a: left, b: this.parseUnary() };
        continue;
      }
      break;
    }
    return left;
  }

  private parseUnary(): Node {
    const t = this.peek();
    if (t?.k === "op" && t.v === "-") {
      this.eat();
      return { k: "neg", a: this.parseUnary() };
    }
    if (t?.k === "op" && t.v === "+") {
      this.eat();
      return this.parseUnary();
    }
    return this.parsePower();
  }

  private parsePower(): Node {
    const base = this.parsePrimary();
    const t = this.peek();
    if (t?.k === "op" && t.v === "^") {
      this.eat();
      return { k: "bin", op: "^", a: base, b: this.parseUnary() };
    }
    return base;
  }

  private parsePrimary(): Node {
    const t = this.eat();
    if (!t) fail("A expressão acabou antes da hora.");
    if (t.k === "n") return { k: "n", v: t.v };
    if (t.k === "lp") {
      const inner = this.parseExpr();
      const close = this.eat();
      if (close?.k !== "rp") fail("Falta fechar um parêntese.");
      return inner;
    }
    if (t.k === "id") {
      if (t.v === "x") return { k: "x" };
      if (t.v === "y") return { k: "y" };
      if (t.v === "pi") return { k: "n", v: Math.PI };
      if (t.v === "e") return { k: "n", v: Math.E };
      if (t.v === "tau") return { k: "n", v: Math.PI * 2 };
      if (ONE.has(t.v) || TWO.has(t.v)) return this.parseCall(t.v);
      fail(`Não conheço “${t.v}”. Tente sen, cos, x ou y.`);
    }
    fail("A expressão acabou antes da hora.");
  }

  private parseCall(name: string): Node {
    const arity = TWO.has(name) ? 2 : 1;
    const next = this.peek();
    if (next?.k !== "lp") {
      if (arity === 2) fail(`${name} precisa de dois valores, como ${name}(y, x).`);
      return { k: "call", f: name, args: [this.parseUnary()] };
    }
    this.eat();
    if (this.peek()?.k === "rp") fail(`${name} precisa de um valor.`);
    const args: Node[] = [this.parseExpr()];
    while (this.peek()?.k === "cm") {
      this.eat();
      args.push(this.parseExpr());
    }
    const close = this.eat();
    if (close?.k !== "rp") fail("Falta fechar um parêntese.");
    if (args.length !== arity) {
      fail(arity === 1 ? `${name} usa um valor só.` : `${name} usa dois valores.`);
    }
    return { k: "call", f: name, args };
  }
}

function callFn(name: string, args: number[]): number {
  const a = args[0] ?? 0;
  const b = args[1] ?? 0;
  switch (name) {
    case "sin":
    case "sen":
      return Math.sin(a);
    case "cos":
      return Math.cos(a);
    case "tan":
    case "tg":
      return Math.tan(a);
    case "asin":
      return Math.asin(a);
    case "acos":
      return Math.acos(a);
    case "atan":
      return Math.atan(a);
    case "sqrt":
      return Math.sqrt(a);
    case "abs":
      return Math.abs(a);
    case "exp":
      return Math.exp(a);
    case "log":
    case "ln":
      return Math.log(a);
    case "sign":
      return Math.sign(a);
    case "floor":
      return Math.floor(a);
    case "ceil":
      return Math.ceil(a);
    case "atan2":
      return Math.atan2(a, b);
    case "min":
      return Math.min(a, b);
    case "max":
      return Math.max(a, b);
    case "hypot":
      return Math.hypot(a, b);
    case "pow":
      return a ** b;
    default:
      return NaN;
  }
}

function evaluate(node: Node, x: number, y: number): number {
  switch (node.k) {
    case "n":
      return node.v;
    case "x":
      return x;
    case "y":
      return y;
    case "neg":
      return -evaluate(node.a, x, y);
    case "bin": {
      const l = evaluate(node.a, x, y);
      const r = evaluate(node.b, x, y);
      switch (node.op) {
        case "+":
          return l + r;
        case "-":
          return l - r;
        case "*":
          return l * r;
        case "/":
          return l / r;
        case "^":
          return l ** r;
      }
      return NaN;
    }
    case "call":
      return callFn(
        node.f,
        node.args.map((arg) => evaluate(arg, x, y)),
      );
  }
}

export function compileExpr(source: string): CompileResult {
  try {
    const node = new Parser(tokenize(source.trim())).parse();
    const fn: FieldFn = (x, y) => evaluate(node, x, y);
    const probe = fn(0.37, -0.21);
    if (typeof probe !== "number") return { ok: false, error: "Essa expressão não deu um número." };
    return { ok: true, fn };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não consegui ler essa expressão.";
    return { ok: false, error: message };
  }
}
