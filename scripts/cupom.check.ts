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
// DN 2027: parcelado aceita inscrição até 27/12; à vista R$600 até 31/12
const DT = (x: string) => new Date(x);
assert.equal(t.parcelamentoAberto(dn, DT("2026-12-27T23:59:00-03:00")), true);
assert.equal(t.parcelamentoAberto(dn, DT("2026-12-28T00:00:01-03:00")), false);
assert.equal(t.parcelamentoAberto(t.get("joelho")!), false);
assert.equal(t.avistaVigente(dn, DT("2026-12-31T23:59:00-03:00"))!.valorCents, 60000);
assert.equal(t.avistaVigente(dn, DT("2027-01-01T00:00:01-03:00")), null);
assert.equal(t.avistaVigente(t.get("joelho")!), null);
// indicação em cima do à vista: comprador paga R$600 (cashback sai por fora)
const ind600 = t.aplicarCupom(dn, { ...dn.lotes[0], valorCents: 60000 }, "TN5T");
assert.equal(ind600, null); // sem código cadastrado ainda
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
// Parcelado DN 2027: 225 até 27/12, 225 até 27/01, 200 até 27/02
const D = (x: string) => new Date(x + "T12:00:00-03:00");
assert.equal(dn.parcelas!.reduce((s2, p) => s2 + p.valorCents, 0), 65000);
assert.deepEqual(t.proximaParcela(dn, 0, D("2026-12-11")), { valorCents: 22500, ate: "2026-12-27T23:59:59-03:00", numero: 1, total: 3 });
assert.equal(t.proximaParcela(dn, 0, D("2027-01-10"))!.valorCents, 22500); // 1ª vencida = entrada
assert.equal(t.proximaParcela(dn, 0, D("2027-02-01"))!.valorCents, 45000); // 1ª+2ª
assert.equal(t.proximaParcela(dn, 22500, D("2026-12-20"))!.numero, 2);
assert.equal(t.proximaParcela(dn, 22500, D("2026-12-20"))!.valorCents, 22500);
assert.equal(t.proximaParcela(dn, 22500, D("2027-02-01"))!.valorCents, 22500); // não puxa a 3ª antes da hora
assert.equal(t.proximaParcela(dn, 45000, D("2027-02-01"))!.valorCents, 20000);
assert.equal(t.proximaParcela(dn, 65000, D("2027-02-01")), null);
const pai = await o.create({ amountCents: 22500, description: "dn · parcela 1/3", fullAmountCents: 65000 });
await o.markPaid(pai.id, { transactionId: "p1", paidAmountCents: 22500 });
const f2 = await o.create({ amountCents: 22500, description: "dn · parcela 2/3", parentId: pai.id });
await o.markPaid(f2.id, { transactionId: "p2", paidAmountCents: 22500 });
assert.deepEqual(await o.situacao((await o.get(pai.id))!), { pagoCents: 45000, saldoCents: 20000 });
const f3 = await o.create({ amountCents: 20000, description: "dn · parcela 3/3", parentId: pai.id });
await o.markPaid(f3.id, { transactionId: "p3", paidAmountCents: 20000 });
assert.equal((await o.situacao((await o.get(pai.id))!)).saldoCents, 0);
assert.ok((await o.get(pai.id))!.balancePaidAt);
console.log("ok parcelas");
