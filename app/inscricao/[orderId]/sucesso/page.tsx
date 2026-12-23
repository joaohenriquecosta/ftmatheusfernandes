import { createHash } from "node:crypto";
import { notFound } from "next/navigation";

import { MetaCompra } from "@/components/meta-pixel";
import * as notify from "@/models/notify";
import * as order from "@/models/order";
import * as payment from "@/models/payment";
import * as turmaModel from "@/models/turma";

// Só pagamento recente vira compra na Meta: a página é revisitada meses depois
// (link das parcelas), às vezes em outro aparelho.
function pagoHaPouco(o: order.Order): boolean {
  return !!o.paidAt && Date.now() - new Date(o.paidAt).getTime() < 24 * 60 * 60 * 1000;
}

function formatCents(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function pickFirst(v: string | string[] | undefined): string | undefined {
  if (Array.isArray(v)) return v[0];
  return v;
}

type Search = Promise<{ [key: string]: string | string[] | undefined }>;

async function attemptVerifyFromQuery(orderId: string, search: Awaited<Search>) {
  const transactionId = pickFirst(search.transaction_nsu);
  const slug = pickFirst(search.slug);
  const receiptUrl = pickFirst(search.receipt_url);
  if (!transactionId || !slug) return;

  const found = await order.get(orderId);
  if (!found || found.status === "paid") return;

  try {
    const status = await payment.verify({ orderId, transactionId, slug });
    if (status.paid) {
      const paid = await order.markPaid(orderId, {
        transactionId,
        paidAmountCents: status.paidAmountCents,
        method: status.method,
        receiptUrl,
      });
      if (paid) await Promise.all([notify.orderEvent("paid", paid), notify.customerPaid(paid)]);
    }
  } catch (err) {
    console.error(
      "[sucesso] payment.verify failed",
      err instanceof Error ? err.message : err,
    );
  }
}

export default async function SucessoPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderId: string }>;
  searchParams: Search;
}) {
  const [{ orderId }, search] = await Promise.all([params, searchParams]);

  await attemptVerifyFromQuery(orderId, search);

  const found = await order.get(orderId);
  if (!found) notFound();

  const paid = found.status === "paid";
  const erroCheckout = pickFirst(search.erro) === "checkout";

  // Parcela/restante: o link de pagar o próximo fica aqui também (não só no
  // e-mail, que pode cair no spam ou ter sido digitado errado).
  const pai = found.parentId ? await order.get(found.parentId) : found;
  const situacao = pai && pai.status === "paid" ? await order.situacao(pai) : undefined;
  const saldo = situacao?.saldoCents ?? 0;
  const turma = pai?.context?.startsWith("turma:") ? turmaModel.get(pai.context.slice(6)) : undefined;
  const prox =
    saldo && turma && pai?.description.includes(" · parcela ")
      ? turmaModel.proximaParcela(turma, situacao!.pagoCents)
      : null;
  const dia = (iso?: string) =>
    iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "";

  return (
    <main className="min-h-screen bg-[#FAF7F1] px-6 py-16 text-[#1A1F1B] md:px-12 md:py-24">
      {!paid && <meta httpEquiv="refresh" content="5" />}
      {/* Só a inscrição conta como compra (com o valor cheio do curso); parcelas não. */}
      {paid && !found.parentId && turma && pagoHaPouco(found) && (
        <MetaCompra
          eventId={createHash("sha256").update(`meta:${found.id}`).digest("hex").slice(0, 32)}
          valorCents={found.fullAmountCents ?? found.amountCents}
          curso={turma.nome}
        />
      )}
      <div className="mx-auto max-w-[560px]">
        {erroCheckout && (
          <p role="alert" className="mb-8 border-l-2 border-red-700 pl-3 text-[13px] text-red-700">
            Não conseguimos abrir o pagamento agora. Tente de novo em instantes;
            se continuar, fale com a gente no WhatsApp (16) 99116-7474.
          </p>
        )}
        <div className="mb-3 inline-flex items-center gap-3 text-[11px] font-semibold tracking-[0.3em] text-[#E89B3C] uppercase">
          <span className="h-px w-8 bg-[#E89B3C]" />
          <span>
            {paid ? "Pagamento confirmado" : "Pagamento em processamento"}
          </span>
        </div>

        <h1
          className="mb-8 text-[clamp(32px,5vw,48px)] leading-[1.05] tracking-[-0.02em] text-[#1F4A33]"
          style={{ fontFamily: "var(--font-fraunces), Georgia, serif" }}
        >
          {paid ? (
            <>
              Recebemos seu pagamento.{" "}
              <em className="font-light text-[#E89B3C] italic">Obrigado.</em>
            </>
          ) : (
            <>
              Aguardando a confirmação do{" "}
              <em className="font-light text-[#E89B3C] italic">pagamento.</em>
            </>
          )}
        </h1>

        <div className="space-y-4 border-y border-[#1F4A33]/15 py-6 text-[14px]">
          <Row label="Descrição" value={found.description} />
          <Row label="Valor" value={formatCents(found.amountCents)} />
          {found.paidAmountCents != null && (
            <Row label="Pago" value={formatCents(found.paidAmountCents)} />
          )}
          {found.paymentMethod && (
            <Row label="Método" value={prettyMethod(found.paymentMethod)} />
          )}
          <Row label="Pedido" value={found.id} mono />
        </div>

        {!paid && (
          <p className="mt-6 text-[14px] leading-[1.6] text-[#4A524C]">
            Se você acabou de pagar via PIX, a confirmação chega em segundos.
            Esta página se atualiza sozinha.
          </p>
        )}

        {paid && saldo > 0 && pai && (
          <div className="mt-8 border border-[#E89B3C] p-5 text-[14px] leading-[1.6] text-[#1A1F1B]">
            <p>
              {prox ? (
                <>
                  Próxima parcela: <strong>{formatCents(Math.min(prox.valorCents, saldo))}</strong> até{" "}
                  <strong>{dia(prox.ate)}</strong>. Falta {formatCents(saldo)} no total.
                </>
              ) : (
                <>
                  Falta <strong>{formatCents(saldo)}</strong>
                  {pai.balanceDueAt ? <>, a pagar até <strong>{dia(pai.balanceDueAt)}</strong></> : null}.
                </>
              )}
            </p>
            <a
              href={`/api/pedidos/${pai.id}/saldo`}
              className="mt-4 inline-block bg-[#E89B3C] px-5 py-3 text-[12px] font-semibold tracking-[0.12em] text-[#1F4A33] uppercase"
            >
              {prox ? "Pagar próxima parcela" : "Pagar restante"}
            </a>
            {prox && (
              <p className="mt-3 text-[13px]">
                <a href={`/api/pedidos/${pai.id}/saldo?tudo=1`} className="text-[#1F4A33] underline underline-offset-2">
                  Prefere quitar tudo agora ({formatCents(saldo)})?
                </a>
              </p>
            )}
            <p className="mt-3 text-[12px] text-[#4A524C]">
              Pix ou cartão. O mesmo link também chega no seu e-mail. Guarde
              esta página ou o e-mail.
            </p>
          </div>
        )}

        {found.receiptUrl && (
          <a
            href={found.receiptUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-8 inline-flex items-center gap-2 text-[12px] font-semibold tracking-[0.2em] text-[#1F4A33] uppercase transition-colors hover:text-[#E89B3C]"
          >
            Ver comprovante →
          </a>
        )}

        <div className="mt-10">
          {/* Carga completa, sem <Link>: o pixel de "/" não pode dividir o documento com esta URL. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/"
            className="inline-flex items-center gap-2 text-[12px] font-semibold tracking-[0.2em] text-[#1F4A33] uppercase transition-colors hover:text-[#E89B3C]"
          >
            ← Voltar ao site
          </a>
        </div>
      </div>
    </main>
  );
}

function prettyMethod(m: string): string {
  if (m === "credit_card") return "Cartão de crédito";
  if (m === "pix") return "PIX";
  return m;
}

function Row({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-[10px] font-semibold tracking-[0.22em] text-[#4A524C]/80 uppercase">
        {label}
      </span>
      <span
        className={`text-right text-[14px] text-[#1F4A33] ${mono ? "font-mono text-[12px]" : ""}`}
      >
        {value}
      </span>
    </div>
  );
}
