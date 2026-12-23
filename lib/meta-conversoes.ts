import { createHash } from "node:crypto";

import { COOKIE_ESCOLHA, lerEscolha } from "@/lib/consentimento";
import type { Order } from "@/models/order";
import * as orderModel from "@/models/order";
import * as turmaModel from "@/models/turma";

/**
 * API de Conversões da Meta: a compra sai do servidor quando o pedido vira
 * pago, mesmo que a pessoa pague no Pix e não volte ao site. É o único lugar
 * que envia Purchase (o navegador não envia, para não contar em dobro).
 *
 * Só para quem aceitou os cookies de anúncio. Vão os cookies do pixel e o user
 * agent, guardados na inscrição e apagados depois do envio. Nunca nome, e-mail,
 * telefone, IP ou o id do pedido.
 */
export type Rastro = {
  fbp?: string;
  fbc?: string;
  ua: string;
  /** Quando a pessoa aceitou os cookies de anúncio (ISO). */
  aceite?: string;
};

const API = process.env.META_GRAPH_URL ?? "https://graph.facebook.com";
const VERSAO = "v27.0";
const COOKIE = /^fb\.\d\.\d+\.[\w.-]{1,400}$/;

/** O valor, se tiver o formato dos cookies do pixel. */
export function cookieMeta(v: unknown): string | undefined {
  return typeof v === "string" && COOKIE.test(v) ? v : undefined;
}

/** Sem aceite ou sem cookie do pixel não há rastro, e nada é enviado. */
export function lerRastro(
  cookie: (nome: string) => string | undefined,
  userAgent: string | null,
): Rastro | undefined {
  const aceite = lerEscolha(cookie(COOKIE_ESCOLHA));
  if (aceite?.escolha !== "sim") return undefined;
  const fbp = cookieMeta(cookie("_fbp"));
  const fbc = cookieMeta(cookie("_fbc"));
  if ((!fbp && !fbc) || !userAgent) return undefined;
  return { fbp, fbc, ua: userAgent.slice(0, 500), aceite: aceite.em };
}

/** Monta o evento, ou null quando o pedido não é uma inscrição nova rastreada. */
export function eventoCompra(o: Order) {
  const turma = o.context?.startsWith("turma:") ? turmaModel.get(o.context.slice(6)) : undefined;
  // Parcelas seguintes (parentId) não são outra compra.
  if (!turma || !o.rastro?.aceite || o.parentId || o.status !== "paid" || !o.paidAt) return null;
  return {
    event_name: "Purchase",
    event_time: Math.floor(new Date(o.paidAt).getTime() / 1000),
    // Hash: o id do pedido abre a página dele e não pode sair daqui.
    event_id: createHash("sha256").update(`meta:${o.id}`).digest("hex").slice(0, 32),
    action_source: "website",
    event_source_url: `https://ftmatheusfernandes.com.br${turmaModel.paginaInscricao(turma)}`,
    user_data: {
      client_user_agent: o.rastro.ua,
      ...(o.rastro.fbp && { fbp: o.rastro.fbp }),
      ...(o.rastro.fbc && { fbc: o.rastro.fbc }),
    },
    custom_data: {
      // Valor cheio do curso, mesmo pagando só a 1ª parcela.
      value: (o.fullAmountCents ?? o.amountCents) / 100,
      currency: "BRL",
      content_name: turma.nome,
    },
  };
}

/** Nunca lança: medição de anúncio não pode atrapalhar pagamento. */
export async function enviarCompra(o: Order): Promise<void> {
  await enviar(o);
  // Pedido pago: o rastro já cumpriu a função, com ou sem envio.
  if (!o.rastro) return;
  await orderModel.apagarRastro(o.id).catch((err) => {
    console.error("[meta:compra] rastro não apagado", err instanceof Error ? err.message : err);
  });
}

async function enviar(o: Order): Promise<void> {
  const pixel = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim();
  const token = process.env.META_CAPI_TOKEN?.trim();
  if (!pixel || !token) return;
  try {
    const evento = eventoCompra(o);
    if (!evento) return;
    const body = JSON.stringify({ data: [evento], access_token: token });
    for (let tentativa = 1; tentativa <= 3; tentativa++) {
      const erro = await postar(`${API}/${VERSAO}/${pixel}/events`, body);
      if (!erro) return console.log("[meta:compra] enviada", evento.event_id);
      console.error(`[meta:compra] tentativa ${tentativa} falhou:`, erro.msg);
      if (!erro.repetir) return;
      await new Promise((r) => setTimeout(r, tentativa * 500));
    }
  } catch (err) {
    console.error("[meta:compra] falhou", err instanceof Error ? err.message : err);
  }
}

async function postar(url: string, body: string): Promise<{ msg: string; repetir: boolean } | null> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) return null;
    // Só código e mensagem da Meta; o corpo enviado tem o token.
    const j = (await res.json().catch(() => null)) as { error?: { code?: number; message?: string } } | null;
    return {
      msg: `${res.status} ${j?.error?.code ?? ""} ${j?.error?.message ?? ""}`.trim(),
      repetir: res.status >= 500 || res.status === 429,
    };
  } catch (err) {
    return { msg: err instanceof Error ? err.message : "erro de rede", repetir: true };
  }
}
