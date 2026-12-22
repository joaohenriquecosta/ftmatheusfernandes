import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { adminAutorizado } from "@/lib/admin-acesso";
import { agrupar, valores } from "@/models/inscricoes";
import * as lista from "@/models/lista";
import * as order from "@/models/order";
import * as turmaModel from "@/models/turma";
import { CASHBACK_INDICACAO_CENTS } from "@/models/turma";

export const metadata: Metadata = {
  title: "Inscrições",
  robots: { index: false },
};
export const dynamic = "force-dynamic";

const STATUS: Record<order.OrderStatus, string> = { paid: "pago", pending: "não pagou", failed: "falhou" };

export default async function InscricoesPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; turma?: string; ok?: string; erro?: string }>;
}) {
  const { token, turma, ok, erro } = await searchParams;
  if (!adminAutorizado(token)) notFound();

  const rows = await order.list(turma ? `turma:${turma}` : undefined);
  const espera = turma ? await lista.list(turma) : [];
  const g = agrupar(rows);
  const paid = g.pagos;
  const inscritos = paid.filter((o) => !o.parentId).length;
  const brl = (c: number) =>
    (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  // Cashback de indicação: pedidos pagos com descrição "· indicação XXXX".
  const indicacoes = new Map<string, string[]>();
  for (const o of paid) {
    const m = o.description.match(/· indicação (\w+)/);
    if (m) indicacoes.set(m[1], [...(indicacoes.get(m[1]) ?? []), o.customerName ?? o.id.slice(0, 8)]);
  }
  const dt = (iso?: string) =>
    iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—";
  // Parcelas/restante pagos por pedido-pai.
  const filhos = new Map<string, number>();
  for (const o of paid) if (o.parentId) filhos.set(o.parentId, (filhos.get(o.parentId) ?? 0) + o.amountCents);
  const saldo = (o: order.Order) => {
    const cents = order.balanceCents(o, filhos.get(o.id) ?? 0);
    if (!cents) return "—";
    const t = o.context?.startsWith("turma:") ? turmaModel.get(o.context.slice(6)) : undefined;
    const prox = o.description.includes(" · parcela ") && t
      ? turmaModel.proximaParcela(t, o.amountCents + (filhos.get(o.id) ?? 0))
      : null;
    return prox
      ? `${brl(cents)} · próx. ${brl(Math.min(prox.valorCents, cents))} até ${dt(prox.ate).split(",")[0]}`
      : `${brl(cents)} até ${dt(o.balanceDueAt).split(",")[0]}`;
  };

  // Desconto vira "abatido" quando uma parcela de verdade é paga depois dele.
  // Só conta parcela cujo link foi criado depois do desconto (link velho tinha o valor antigo).
  // Desconto que zerou o saldo também está abatido.
  const descontoAbatido = (d: order.Order) =>
    paid.some((x) => x.parentId === d.parentId && x.paymentMethod !== "desconto" && x.createdAt > d.createdAt)
    || !!paid.find((p) => p.id === d.parentId)?.balancePaidAt;
  const descontos = (paiId: string) =>
    paid.filter((x) => x.parentId === paiId && x.paymentMethod === "desconto").reduce((t, x) => t + x.amountCents, 0);

  const soma = (k: keyof ReturnType<typeof valores>) => paid.reduce((t, o) => t + valores(o)[k], 0);

  const tabela = (linhas: order.Order[]) => (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-[#1F4A33]/30 text-[10px] tracking-[0.2em] text-[#4A524C] uppercase">
            {["Criado", "Status", "Nome", "E-mail", "WhatsApp", "Cobrado", "Taxa cartão", "Líquido", "Saldo", "Método", "Pago em", "Registro", "Curso", "Pedido"].map((h) => (
              <th key={h} className="py-2 pr-4 font-semibold">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((o) => (
            <tr key={o.id} className="border-b border-[#1F4A33]/10 align-top">
              <td className="py-2 pr-4 whitespace-nowrap">{dt(o.createdAt)}</td>
              <td className={`py-2 pr-4 font-semibold ${o.status === "paid" && !(o.paymentMethod === "desconto" && !descontoAbatido(o)) ? "text-green-700" : "text-[#E89B3C]"}`}>
                {o.paymentMethod === "desconto"
                  ? `${descontoAbatido(o) ? "desconto abatido" : "desconto a abater na próxima parcela"} · ${o.description.match(/desconto \((.*)\)$/)?.[1] ?? ""}`
                  : o.parentId ? `${STATUS[o.status]} · ${o.description.match(/parcela \d+\/\d+/)?.[0] ?? "restante"}` : STATUS[o.status]}
              </td>
              <td className="py-2 pr-4">
                {o.customerName ?? "—"}
                {o.status === "paid" && !o.parentId && g.pagouMaisDeUmaVez.has(g.pessoa(o)) && (
                  <div className="font-semibold text-red-700">⚠ 2 inscrições pagas</div>
                )}
                {"tentativas" in o && (o as { tentativas: number }).tentativas > 1 && (
                  <div className="text-[#4A524C]">{(o as { tentativas: number }).tentativas} tentativas</div>
                )}
              </td>
              <td className="py-2 pr-4">{o.customerEmail ?? "—"}</td>
              <td className="py-2 pr-4 whitespace-nowrap">{o.customerPhone ?? "—"}</td>
              <td className="py-2 pr-4 whitespace-nowrap">
                {o.paymentMethod === "desconto" ? `−${brl(o.amountCents)}` : brl(valores(o).cobradoCents)}
              </td>
              <td className="py-2 pr-4 whitespace-nowrap">{o.status === "paid" && valores(o).taxaCents ? brl(valores(o).taxaCents) : "—"}</td>
              <td className="py-2 pr-4 whitespace-nowrap font-semibold">{o.status === "paid" ? brl(valores(o).liquidoCents) : "—"}</td>
              <td className={`py-2 pr-4 whitespace-nowrap ${saldo(o) !== "—" ? "font-semibold text-red-700" : ""}`}>
                {saldo(o)}
                {descontos(o.id) > 0 && (
                  <div className="text-[10px] font-normal text-[#4A524C]">já com −{brl(descontos(o.id))} de desconto</div>
                )}
                {saldo(o) !== "—" && (
                  <div className="text-[10px] font-normal text-[#4A524C] select-all">
                    /api/pedidos/{o.id}/saldo
                  </div>
                )}
                {saldo(o) !== "—" && (
                  <details className="mt-1 font-normal text-[#1A1F1B]">
                    <summary className="cursor-pointer text-[10px] text-[#1F4A33] underline">dar desconto no saldo</summary>
                    <form method="post" action="/api/admin/desconto" className="mt-2 flex flex-col gap-1 text-[11px]">
                      <input type="hidden" name="token" value={token} />
                      <input type="hidden" name="turma" value={turma ?? ""} />
                      <input type="hidden" name="pedido" value={o.id} />
                      <label>
                        Valor (R$){" "}
                        <input name="valor" defaultValue="50" inputMode="decimal" required className="w-16 border border-[#1F4A33]/40 bg-white px-1" />
                      </label>
                      <label>
                        Motivo{" "}
                        <input name="motivo" defaultValue="indicação de " maxLength={80} required className="w-48 border border-[#1F4A33]/40 bg-white px-1" />
                      </label>
                      <button className="w-fit bg-[#1F4A33] px-2 py-1 text-white">Aplicar desconto</button>
                    </form>
                  </details>
                )}
              </td>
              <td className="py-2 pr-4">{o.paymentMethod === "desconto" ? "—" : (o.paymentMethod ?? "—")}</td>
              <td className="py-2 pr-4 whitespace-nowrap">{o.paymentMethod === "desconto" ? "—" : dt(o.paidAt)}</td>
              <td className="py-2 pr-4">{o.registro ?? "—"}</td>
              <td className="py-2 pr-4">{o.context ?? "—"}</td>
              <td className="py-2 pr-4 text-[10px] text-[#4A524C]">{o.id.slice(0, 8)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <main className="min-h-screen bg-[#FAF7F1] px-6 py-12 font-mono text-[12px] text-[#1A1F1B]">
      <h1 className="mb-1 text-[20px] text-[#1F4A33]">
        Inscrições {turma ? `· ${turma}` : ""}
      </h1>
      <p className="mb-8 text-[#4A524C]">
        {inscritos} inscritos ·{" "}
        <b>{brl(soma("liquidoCents"))} líquido</b> ({brl(soma("cobradoCents"))} cobrado − {brl(soma("taxaCents"))} de taxa do
        cartão) ·{" "}
        {g.naoConcluidos.length} não concluídos
      </p>
      {ok === "desconto" && <p className="mb-6 font-semibold text-green-700">Desconto aplicado. A próxima parcela já sai com o valor novo.</p>}
      {erro && (
        <p className="mb-6 font-semibold text-red-700">
          Desconto não aplicado:{" "}
          {{ valor: "valor inválido ou maior que o saldo.", repetido: "já tem um desconto desse aluno há menos de 2 minutos.", pedido: "pedido não encontrado ou sem saldo." }[erro] ?? erro}
        </p>
      )}
      {g.pagouMaisDeUmaVez.size > 0 && (
        <p className="mb-8 font-semibold text-red-700">
          ⚠ {g.pagouMaisDeUmaVez.size} pessoa(s) com mais de uma inscrição paga nesta turma (linhas marcadas): conferir se
          é vaga para outra pessoa ou pagamento em dobro (aí estornar na InfinitePay).
        </p>
      )}
      {indicacoes.size > 0 && (
        <section className="mb-10">
          <h2 className="mb-2 text-[16px] text-[#1F4A33]">Cashback de indicação</h2>
          <ul className="space-y-1">
            {[...indicacoes].map(([codigo, nomes]) => (
              <li key={codigo}>
                <b>{codigo}</b> · {nomes.length} indicado(s) pago(s) ·{" "}
                <b>{brl(nomes.length * CASHBACK_INDICACAO_CENTS)}</b> a devolver ({nomes.join(", ")})
              </li>
            ))}
          </ul>
        </section>
      )}
      {tabela(paid)}
      {g.naoConcluidos.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-1 text-[16px] text-[#1F4A33]">Não concluídos · {g.naoConcluidos.length}</h2>
          <p className="mb-4 text-[#4A524C]">
            Abriram o pagamento e não pagaram. Uma linha por pessoa (a tentativa mais recente). Bom pra chamar no WhatsApp.
          </p>
          {tabela(g.naoConcluidos)}
        </section>
      )}
      {g.repetidos.length > 0 && (
        <details className="mt-12">
          <summary className="cursor-pointer text-[#4A524C]">
            {g.repetidos.length} tentativa(s) repetida(s) ocultas (de quem já pagou, ou cliques a mais de quem não pagou)
          </summary>
          <div className="mt-4 opacity-70">{tabela(g.repetidos)}</div>
        </details>
      )}
      {espera.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-1 text-[16px] text-[#1F4A33]">Lista de espera · {espera.length}</h2>
          <p className="mb-4 text-[#4A524C]">
            {espera.filter((x) => x.perfil === "estudante").length} estudantes ·{" "}
            {espera.filter((x) => x.perfil === "profissional").length} profissionais
          </p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#1F4A33]/30 text-[10px] tracking-[0.2em] text-[#4A524C] uppercase">
                  {["Quando", "Nome", "E-mail", "WhatsApp", "Perfil", "Origem"].map((h) => (
                    <th key={h} className="py-2 pr-4 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {espera.map((x) => (
                  <tr key={x.id} className="border-b border-[#1F4A33]/10 align-top">
                    <td className="py-2 pr-4 whitespace-nowrap">{dt(x.createdAt)}</td>
                    <td className="py-2 pr-4">{x.nome}</td>
                    <td className="py-2 pr-4">{x.email}</td>
                    <td className="py-2 pr-4 whitespace-nowrap">{x.whatsapp}</td>
                    <td className="py-2 pr-4">{x.perfil}</td>
                    <td className="py-2 pr-4">{x.origem ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
