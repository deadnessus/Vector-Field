import { test } from "node:test";
import assert from "node:assert/strict";
import { compileExpr } from "../src/lib/field/expr.ts";
import { PRESETS } from "../src/lib/field/presets.ts";
import { describeSample, fmt, sampleField } from "../src/lib/field/sample.ts";

function fn(source: string) {
  const result = compileExpr(source);
  assert.ok(result.ok, result.ok ? "" : result.error);
  return result.fn;
}

test("todos os campos prontos funcionam", () => {
  for (const preset of PRESETS) {
    const vx = fn(preset.vx);
    const vy = fn(preset.vy);
    assert.ok(Number.isFinite(vx(0.3, -0.7)) && Number.isFinite(vy(0.3, -0.7)), preset.name);
  }
});

test("sen e tg valem o mesmo que sin e tan", () => {
  assert.equal(fn("sen(x)")(0.7, 0), Math.sin(0.7));
  assert.equal(fn("tg(y)")(0, 0.4), Math.tan(0.4));
  assert.equal(fn("2sen(x)cos(y)")(0.5, 0.2), 2 * Math.sin(0.5) * Math.cos(0.2));
});

test("o parser continua igual: precedência, potência e multiplicação implícita", () => {
  assert.equal(fn("-x^2")(3, 0), -9);
  assert.equal(fn("2x + 3y")(1, 2), 8);
  assert.equal(fn("x ** 2")(4, 0), 16);
  assert.equal(fn("atan2(y, x)")(1, 1), Math.atan2(1, 1));
});

test("erros em português", () => {
  const cases: [string, RegExp][] = [
    ["sin(x", /parêntese/],
    ["", /Escreva uma expressão/],
    ["x +", /acabou antes da hora/],
    ["banana", /Não conheço/],
    ["atan2(x)", /dois valores/],
    ["x $ y", /Não entendi/],
  ];
  for (const [source, pattern] of cases) {
    const result = compileExpr(source);
    assert.equal(result.ok, false, source);
    if (!result.ok) assert.match(result.error, pattern, source);
  }
});

test("leitura: ruído perto de zero vira 0.00", () => {
  assert.equal(fmt(2.8e-14), "0.00");
  assert.equal(fmt(-3e-9), "0.00");
  assert.equal(fmt(0.005), "5.0e-3");
  assert.equal(fmt(1.234), "1.23");
});

test("descrição em português", () => {
  const sample = sampleField(fn("-y"), fn("x"), 1, 0);
  assert.match(describeSample(sample), /^Aponta para o norte, girando no sentido anti-horário/);
});
