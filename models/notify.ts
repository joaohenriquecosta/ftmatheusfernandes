import { Resend } from "resend";

import type { Order } from "@/models/order";
import { resolveBaseUrl } from "@/models/infinitepay";
import * as order from "@/models/order";
import * as turmaModel from "@/models/turma";

// E-mail pro Matheus a cada evento (clique no checkout / pagamento confirmado)
// com a lista atualizada de inscritos da turma. Falha silenciosa: notificação
// nunca derruba o fluxo de pagamento.
const FROM = "Inscrições <inscricoes@ftmatheusfernandes.com.br>";
const TO = (process.env.NOTIFY_TO ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const brl = (c: number) =>
  (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dt = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

export async function orderEvent(
  kind: "clicked" | "paid",
  o: Order,
): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key || TO.length === 0 || !o.context) return;
  try {
    const all = await order.list(o.context);
    // Pedido de saldo (parentId) entra no total recebido, mas não conta como inscrito.
    const paid = all.filter((x) => x.status === "paid" && !x.parentId);
    const total = paid.reduce((s, x) => s + (x.paidAmountCents ?? x.amountCents), 0);
    const curso = o.description.split(" · ")[0];

    const subject =
      kind === "paid"
        ? `✅ Pagamento confirmado: ${o.customerName ?? "—"} · ${curso} (${paid.length} pagos)`
        : `👀 Novo clique no checkout: ${o.customerName ?? "—"} · ${curso}`;

    await new Resend(key).emails.send({
      from: FROM,
      to: TO,
      subject,
      html: html(kind, o, all, paid.length, total, curso),
    });
  } catch (err) {
    console.error("[notify] failed", err instanceof Error ? err.message : err);
  }
}

// E-mail pro aluno: inscrição confirmada (+ link do restante se pagou só o sinal)
// ou restante recebido. Mesma regra: falha silenciosa.
export async function customerPaid(o: Order): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key || !o.customerEmail) return;
  try {
    const t = o.context?.startsWith("turma:")
      ? turmaModel.get(o.context.slice(6))
      : undefined;
    const curso = t?.nome ?? o.description.split(" · ")[0];
    const nome = esc(o.customerName?.split(" ")[0] ?? "");
    const dia = (iso?: string) =>
      iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "";

    // Pedido de inscrição (pai): o próprio o. Parcela/restante: o pai.
    const pai = o.parentId ? await order.get(o.parentId) : o;
    const { pagoCents, saldoCents: saldo } = pai
      ? await order.situacao(pai)
      : { pagoCents: 0, saldoCents: 0 };
    const parcelado = !!pai?.description.includes(" · parcela ");
    const prox = parcelado && t ? turmaModel.proximaParcela(t, pagoCents) : null;
    const caixaSaldo = saldo && pai
      ? `<div style="border:1px solid #E89B3C;padding:16px;margin:20px 0">
          <p style="margin:0 0 12px">${
            prox
              ? `Próxima parcela: <strong>${brl(Math.min(prox.valorCents, saldo))}</strong> até <strong>${dia(prox.ate)}</strong>. Falta ${brl(saldo)} no total.`
              : `Você usou o cupom <strong>${esc(pai.coupon)}</strong> e pagou 50%. Falta <strong>${brl(saldo)}</strong>, a pagar até <strong>${dia(pai.balanceDueAt)}</strong>.`
          }</p>
          <a href="${resolveBaseUrl()}/api/pedidos/${pai.id}/saldo" style="display:inline-block;background:#E89B3C;color:#1F4A33;padding:12px 20px;font-weight:600;text-decoration:none;letter-spacing:.1em;text-transform:uppercase;font-size:13px">${prox ? "Pagar próxima parcela" : "Pagar restante"}</a>
          ${prox ? `<p style="margin:12px 0 0;font-size:13px"><a href="${resolveBaseUrl()}/api/pedidos/${pai.id}/saldo?tudo=1" style="color:#1F4A33">Prefere quitar tudo agora (${brl(saldo)})?</a></p>` : ""}
          <p style="margin:12px 0 0;font-size:12px;color:#4A524C">Pix ou cartão. Guarde este e-mail: o link vale até a quitação.</p>
        </div>`
      : "";

    const corpo = o.parentId
      ? saldo
        ? `<p>Recebemos o pagamento de ${brl(o.amountCents)}. Obrigado!</p>${caixaSaldo}`
        : `<p>Recebemos o pagamento de ${brl(o.amountCents)}. Sua inscrição está <strong>quitada</strong>. Até o curso!</p>`
      : `<p>Sua inscrição no <strong>${esc(curso)}</strong> está confirmada. Recebemos ${brl(o.amountCents)}.</p>
        ${t ? `<p style="color:#4A524C">📅 ${esc(t.datas)}<br>📍 ${esc(t.local)} · ${esc(t.cidade)}/${esc(t.uf)}</p>` : ""}
        ${caixaSaldo}
        <p>Em breve você será adicionado ao grupo da turma no WhatsApp.</p>`;

    await new Resend(key).emails.send({
      from: FROM,
      to: o.customerEmail,
      replyTo: TO[0],
      subject: o.parentId
        ? `Pagamento recebido — ${curso}`
        : `Inscrição confirmada — ${curso}${saldo ? (parcelado ? " (falta o restante das parcelas)" : " (falta o restante)") : ""}`,
      html: `<div style="font-family:Inter,Arial,sans-serif;color:#1A1F1B;max-width:560px;margin:0 auto;padding:24px;line-height:1.55;font-size:15px">
        <div style="border-top:3px solid #1F4A33;padding-top:16px">
          <p style="font-size:18px">Olá${nome ? `, ${nome}` : ""}!</p>
          ${corpo}
          <p style="font-size:12px;color:#4A524C;margin-top:24px">Matheus Fernandes · Pedido ${o.id.slice(0, 8)}</p>
        </div></div>`,
    });
  } catch (err) {
    console.error("[notify:customer] failed", err instanceof Error ? err.message : err);
  }
}

function esc(s: string | undefined): string {
  return (s ?? "—").replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]!);
}

function html(
  kind: "clicked" | "paid",
  o: Order,
  all: Order[],
  paidCount: number,
  totalCents: number,
  curso: string,
): string {
  const rows = all
    .map(
      (x) => `<tr style="border-bottom:1px solid #e5e2da">
        <td style="padding:8px 10px;color:${x.status === "paid" ? "#15803d" : "#E89B3C"};font-weight:600">${x.status === "paid" ? "PAGO" : "clicou"}</td>
        <td style="padding:8px 10px">${esc(x.customerName)}</td>
        <td style="padding:8px 10px">${esc(x.customerEmail)}</td>
        <td style="padding:8px 10px;white-space:nowrap">${esc(x.customerPhone)}</td>
        <td style="padding:8px 10px;white-space:nowrap">${esc(x.paymentMethod)}</td>
        <td style="padding:8px 10px">${esc(x.registro)}</td>
        <td style="padding:8px 10px;white-space:nowrap">${dt(x.paidAt ?? x.createdAt)}</td>
      </tr>`,
    )
    .join("");

  // Saldo do pedido-pai somando as parcelas já pagas (all = pedidos da turma).
  const pai = o.parentId ? all.find((x) => x.id === o.parentId) : o;
  const falta = pai
    ? order.balanceCents(
        pai,
        all.filter((x) => x.parentId === pai.id && x.status === "paid").reduce((s, x) => s + x.amountCents, 0),
      )
    : 0;
  // Dois links de parcela pagos em paralelo: avisa para devolver a diferença.
  const pagoTotal = pai
    ? (pai.status === "paid" ? pai.amountCents : 0) +
      all.filter((x) => x.parentId === pai.id && x.status === "paid").reduce((s, x) => s + x.amountCents, 0)
    : 0;
  const excesso = kind === "paid" && pai?.fullAmountCents ? pagoTotal - pai.fullAmountCents : 0;
  // Mesma pessoa com duas inscrições pagas (form reenviado e os dois pagos).
  const mesmaPessoa = (x: Order) =>
    (!!o.customerEmail && x.customerEmail?.toLowerCase() === o.customerEmail.toLowerCase()) ||
    (!!o.customerPhone && x.customerPhone === o.customerPhone);
  const duplicada =
    kind === "paid" && !o.parentId &&
    all.some((x) => x.id !== o.id && !x.parentId && x.status === "paid" && mesmaPessoa(x));
  const alerta =
    (excesso > 0
      ? ` <strong style="color:#b91c1c">⚠️ Pagou ${brl(excesso)} a mais do que o curso: devolver por Pix.</strong>`
      : "") +
    (duplicada
      ? ` <strong style="color:#b91c1c">⚠️ Essa pessoa já tinha outra inscrição paga: confirmar com ela e devolver a duplicada.</strong>`
      : "");
  const headline =
    kind === "paid"
      ? `<strong style="color:#15803d">${esc(o.customerName)}</strong> pagou ${brl(o.paidAmountCents ?? o.amountCents)}${o.paymentMethod ? ` via ${esc(o.paymentMethod)}` : ""}.${falta ? ` <strong style="color:#b91c1c">${o.coupon ? `Cupom ${esc(o.coupon)}: falta` : "Parcelado: falta"} ${brl(falta)}.</strong>` : ""}${alerta}`
      : `<strong>${esc(o.customerName)}</strong> preencheu a inscrição e foi pro checkout (${brl(o.amountCents)}). Ainda não pagou.`;

  return `<div style="font-family:Inter,Arial,sans-serif;color:#1A1F1B;max-width:720px;margin:0 auto;padding:24px">
    <div style="border-top:3px solid #1F4A33;padding-top:16px">
      <div style="font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:#E89B3C;font-weight:600">${esc(curso)}</div>
      <p style="font-size:17px;line-height:1.5;margin:12px 0 20px">${headline}</p>
      <div style="display:flex;gap:24px;font-size:13px;color:#4A524C;margin-bottom:20px">
        <div><div style="font-size:26px;color:#1F4A33;font-family:Georgia,serif">${paidCount}</div>pagos</div>
        <div><div style="font-size:26px;color:#1F4A33;font-family:Georgia,serif">${all.length}</div>cliques</div>
        <div><div style="font-size:26px;color:#1F4A33;font-family:Georgia,serif">${brl(totalCents)}</div>recebido</div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:13px">
        <thead><tr style="text-align:left;font-size:10px;letter-spacing:.15em;text-transform:uppercase;color:#4A524C;border-bottom:2px solid #1F4A33">
          <th style="padding:8px 10px">Status</th><th style="padding:8px 10px">Nome</th><th style="padding:8px 10px">E-mail</th><th style="padding:8px 10px">WhatsApp</th><th style="padding:8px 10px">Método</th><th style="padding:8px 10px">Registro</th><th style="padding:8px 10px">Quando</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p style="font-size:11px;color:#4A524C;margin-top:24px">Lista completa sempre em <a href="https://ftmatheusfernandes.com.br/admin/inscricoes" style="color:#1F4A33">ftmatheusfernandes.com.br/admin/inscricoes</a> (link com token). Pedido ${o.id}.</p>
    </div>
  </div>`;
}
