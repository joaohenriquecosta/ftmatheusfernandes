import { NextResponse, type NextRequest } from "next/server";

import * as orderModel from "@/models/order";
import * as paymentModel from "@/models/payment";
import * as turmaModel from "@/models/turma";

// Link do e-mail "pagar o restante" / "pagar próxima parcela". O id do pedido
// (UUID) é o token: só quem recebeu o e-mail tem. Gera um pedido-filho e manda
// pra InfinitePay. Pedido parcelado cobra a próxima parcela (mais as vencidas);
// `?tudo=1` quita o saldo inteiro.
export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  try {
    return await abrirSaldo(req, id);
  } catch (err) {
    // Banco ou InfinitePay fora: volta pra página do pedido com aviso.
    const message = err instanceof Error ? err.message : "unknown_error";
    console.error("[pedidos/saldo] failed", message);
    return NextResponse.redirect(new URL(`/inscricao/${id}/sucesso?erro=checkout`, req.url), 303);
  }
}

async function abrirSaldo(req: NextRequest, id: string): Promise<NextResponse> {
  const parent = await orderModel.get(id);
  if (!parent || parent.parentId) {
    return NextResponse.json({ error: "order_not_found" }, { status: 404 });
  }

  const { pagoCents, saldoCents } = await orderModel.situacao(parent);
  if (!saldoCents) {
    return NextResponse.redirect(new URL(`/inscricao/${id}/sucesso`, req.url), 303);
  }

  const base = parent.description
    .replace(" · 50% (sinal)", "")
    .replace(/ · parcela \d+\/\d+$/, "");
  const turma = parent.description.includes(" · parcela ") && parent.context?.startsWith("turma:")
    ? turmaModel.get(parent.context.slice(6))
    : undefined;
  const parcela = turma && !req.nextUrl.searchParams.has("tudo")
    ? turmaModel.proximaParcela(turma, pagoCents)
    : null;
  const amountCents = parcela ? Math.min(parcela.valorCents, saldoCents) : saldoCents;
  const description = parcela
    ? `${base} · parcela ${parcela.numero}/${parcela.total}`
    : `${base} · restante`;

  // Link aberto há pouco (e-mail no celular + página no computador, ou
  // parcela + "quitar tudo"): reaproveita, para nunca haver dois links pagáveis.
  const aberto = await orderModel.filhoPendente(parent.id);
  // Só se o valor ainda for o mesmo: um desconto dado depois muda a parcela.
  if (aberto?.checkoutUrl && aberto.amountCents === amountCents) {
    return NextResponse.redirect(aberto.checkoutUrl, 303);
  }

  const child = await orderModel.create({
    amountCents,
    description,
    context: parent.context,
    customerName: parent.customerName,
    customerEmail: parent.customerEmail,
    customerPhone: parent.customerPhone,
    parentId: parent.id,
  });
  try {
    const link = await paymentModel.create({
      orderId: child.id,
      amountCents,
      description,
      customer: {
        name: parent.customerName,
        email: parent.customerEmail,
        phone: parent.customerPhone,
      },
    });
    await orderModel.attachProviderSlug(child.id, link.providerSlug, link.url);
    return NextResponse.redirect(link.url, 303);
  } catch (err) {
    await orderModel.markFailed(child.id).catch(() => {});
    throw err;
  }
}
