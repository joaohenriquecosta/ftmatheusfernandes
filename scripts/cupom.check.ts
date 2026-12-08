// @ts-nocheck -- run: node --experimental-strip-types scripts/cupom.check.ts
import assert from "node:assert";
import * as t from "../models/turma.ts";
const turma = t.get("dry-needling")!, lote = turma.lotes[0];
// DN 2027: R$650 único, 8 vagas; cupons da turma antiga não valem
const dn = t.get("dry-needling-2027")!;
assert.equal(dn.lotes[0].valorCents, 65000); assert.equal(dn.vagas, 8);
assert.equal(t.aplicarCupom(dn, dn.lotes[0], "INDICACAO"), null);
assert.equal(t.aplicarCupom(dn, dn.lotes[0], "TN5T"), null); // código não cadastrado
assert.equal(t.codigoIndicacao(dn, " tn5t ", { TN5T: { turmas: ["dry-needling-2027"] } }), "TN5T");
assert.equal(t.codigoIndicacao(t.get("joelho")!, "TN5T", { TN5T: { turmas: ["dry-needling-2027"] } }), null);
const c = t.aplicarCupom(turma, lote, " metade ", new Date("2026-10-31T23:00:00-03:00"))!;
assert.equal(c.valorCents, 25000); assert.equal(c.balanceDueAt, "2026-11-14T08:00:00-03:00");
assert.equal(t.aplicarCupom(turma, lote, "METADE", new Date("2026-11-01T00:00:01-03:00")), null);
assert.equal(t.aplicarCupom(turma, lote, "OUTRO"), null);
const ind = t.aplicarCupom(turma, lote, "indicacao", new Date("2026-11-10T12:00:00-03:00"))!;
assert.equal(ind.valorCents, 40000); assert.equal(ind.balanceDueAt, undefined);
assert.equal(t.aplicarCupom(t.get("uberaba")!, lote, "INDICACAO"), null);
console.log("ok");
const o = await import("../models/order.ts");
const ord = await o.create({ amountCents: 25000, description: "x", fullAmountCents: 50000 });
assert.equal(o.balanceCents(ord), 0);
await o.markPaid(ord.id, { transactionId: "t", paidAmountCents: 27000 }); // c/ juros
assert.equal(o.balanceCents((await o.get(ord.id))!), 25000);
console.log("ok saldo");
// saldo quitado via pedido-filho + markPaid idempotente
const filho = await o.create({ amountCents: 25000, description: "y", parentId: ord.id });
assert.ok(await o.markPaid(filho.id, { transactionId: "t2", paidAmountCents: 25000 }));
assert.equal(await o.markPaid(filho.id, { transactionId: "t2", paidAmountCents: 25000 }), undefined);
assert.equal(o.balanceCents((await o.get(ord.id))!), 0);
console.log("ok quitado");
const ip = await import("../models/infinitepay.ts");
assert.equal(ip.normalizePhone("(19) 9812-1569"), "19998121569");
assert.equal(ip.normalizePhone("1633721569"), "1633721569"); // fixo
assert.equal(ip.normalizePhone("16 99123-4569"), "16991234569");
assert.equal(ip.normalizePhone("+55 19 9812-1569"), "19998121569");
console.log("ok phone");
