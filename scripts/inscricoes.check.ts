// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- script solto, roda com node --experimental-strip-types
// @ts-nocheck -- run: node --experimental-strip-types scripts/inscricoes.check.ts
import assert from "node:assert";
import { agrupar } from "../models/inscricoes.ts";

const T = "turma:x";
const o = (id, status, extra = {}) => ({
  id, status, amountCents: 22500, description: "x", context: T,
  createdAt: `2026-12-16T21:0${id.length}:00Z`, ...extra,
});

// Pagou depois de uma tentativa: a tentativa vai para "repetidos".
let g = agrupar([
  o("b2", "paid", { customerEmail: "Bruna@x.com ", customerPhone: "16992315022", createdAt: "2026-12-16T21:01:00Z" }),
  o("b1", "pending", { customerEmail: "bruna@x.com", customerPhone: "16992315022", createdAt: "2026-12-16T20:59:00Z" }),
]);
assert.equal(g.pagos.length, 1); assert.equal(g.naoConcluidos.length, 0); assert.deepEqual(g.repetidos.map((r) => r.id), ["b1"]);

// Mesmo WhatsApp com e-mail diferente (e com +55): ainda é a mesma pessoa.
g = agrupar([
  o("c2", "paid", { customerEmail: "c@x.com", customerPhone: "(16) 99231-5022" }),
  o("c1", "pending", { customerEmail: "outro@x.com", customerPhone: "+55 16 99231-5022" }),
]);
assert.equal(g.repetidos.length, 1); assert.equal(g.naoConcluidos.length, 0);

// Só tentou: aparece uma vez em "não concluídos", a mais recente, com contagem.
g = agrupar([
  o("d1", "pending", { customerEmail: "d@x.com", createdAt: "2026-12-10T10:00:00Z" }),
  o("d2", "failed", { customerEmail: "d@x.com", createdAt: "2026-12-11T10:00:00Z" }),
  o("d3", "pending", { customerEmail: "d@x.com", createdAt: "2026-12-09T10:00:00Z" }),
]);
assert.equal(g.naoConcluidos.length, 1); assert.equal(g.naoConcluidos[0].id, "d2");
assert.equal(g.naoConcluidos[0].tentativas, 3); assert.equal(g.repetidos.length, 2);

// Parcela pendente de quem já pagou o sinal não vira "não concluído".
g = agrupar([o("e1", "paid", { customerEmail: "e@x.com" }), o("e2", "pending", { customerEmail: "e@x.com", parentId: "e1" })]);
assert.equal(g.naoConcluidos.length, 0); assert.equal(g.repetidos.length, 1);

// Pagou duas vezes na mesma turma: sinaliza; em turmas diferentes, não.
g = agrupar([o("f1", "paid", { customerEmail: "f@x.com" }), o("f2", "paid", { customerEmail: "F@x.com" })]);
assert.equal(g.pagouMaisDeUmaVez.size, 1);
g = agrupar([o("h1", "paid", { customerEmail: "h@x.com" }), o("h2", "paid", { customerEmail: "h@x.com", context: "turma:y" })]);
assert.equal(g.pagouMaisDeUmaVez.size, 0);
console.log("ok inscricoes");
// Entrada em ordem crescente: a cópia que vai para "repetidos" não carrega contagem.
g = agrupar([
  o("k1", "pending", { customerEmail: "k@x.com", createdAt: "2026-12-01T10:00:00Z" }),
  o("k2", "pending", { customerEmail: "k@x.com", createdAt: "2026-12-02T10:00:00Z" }),
]);
assert.equal("tentativas" in g.repetidos[0], false); assert.equal(g.naoConcluidos[0].tentativas, 2);
// Tronco 0 no DDD é o mesmo número.
g = agrupar([o("m1", "paid", { customerPhone: "016 99231-5022" }), o("m2", "pending", { customerPhone: "16992315022" })]);
assert.equal(g.repetidos.length, 1);
console.log("ok inscricoes 2");
// Taxa do cartão: aluno pagou 239,34 por uma parcela de 225 → taxa 14,34, líquido 225.
import { valores } from "../models/inscricoes.ts";
assert.deepEqual(valores(o("t1", "paid", { paidAmountCents: 23934 })), { cobradoCents: 23934, taxaCents: 1434, liquidoCents: 22500 });
assert.deepEqual(valores(o("t2", "paid", { paidAmountCents: 22500 })), { cobradoCents: 22500, taxaCents: 0, liquidoCents: 22500 });
console.log("ok taxa");
