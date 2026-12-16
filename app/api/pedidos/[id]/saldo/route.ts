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

  try {
    const child = await orderModel.create({
      amountCents,
      description,
      context: parent.context,
      customerName: parent.customerName,
      customerEmail: parent.customerEmail,
      customerPhone: parent.customerPhone,
      parentId: parent.id,
    });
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
    await orderModel.attachProviderSlug(child.id, link.providerSlug);
    return NextResponse.redirect(link.url, 303);
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown_error";
    console.error("[pedidos/saldo] payment.create failed", message);
    return NextResponse.redirect(new URL(`/inscricao/${id}/sucesso?erro=checkout`, req.url), 303);
  }
}
