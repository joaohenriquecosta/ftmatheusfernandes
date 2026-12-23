import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";

import type { Rastro } from "@/lib/meta-conversoes";

export type OrderStatus = "pending" | "paid" | "failed";

export type Order = {
  id: string;
  amountCents: number;
  description: string;
  status: OrderStatus;
  createdAt: string;
  paidAt?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  context?: string;
  providerSlug?: string;
  providerTransactionId?: string;
  paidAmountCents?: number;
  paymentMethod?: string;
  receiptUrl?: string;
  /** Cupom aplicado (ex.: METADE). */
  coupon?: string;
  /** Preço cheio do curso. Se > amountCents, o pedido é um sinal e falta saldo. */
  fullAmountCents?: number;
  /** Prazo para quitar o saldo (início do curso). */
  balanceDueAt?: string;
  /** Quando o saldo foi quitado (pedido-filho pago). */
  balancePaidAt?: string;
  /** Pedido-filho de saldo: aponta pro pedido do sinal. */
  parentId?: string;
  /** Categoria e registro (ex.: "Estudante · UFSCar · último ano · matrícula 123"). */
  registro?: string;
  /** URL do checkout da InfinitePay (reaproveitada se o aluno clicar de novo). */
  checkoutUrl?: string;
  /** Cookies do pixel da Meta e navegador, só com aceite (ver lib/meta-conversoes). Temporário. */
  rastro?: Rastro;
};

// Persistência: Neon Postgres quando DATABASE_URL existe; senão Map em memória
// (dev local sem banco). ponytail: tabela criada on-demand, sem migrations.
const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;

const globalForStore = globalThis as unknown as {
  __ftmf_order_store?: Map<string, Order>;
  __ftmf_order_schema?: Promise<unknown>;
};
const mem: Map<string, Order> =
  globalForStore.__ftmf_order_store ?? new Map<string, Order>();
globalForStore.__ftmf_order_store = mem;

function ensureSchema(): Promise<unknown> {
  if (!sql) return Promise.resolve();
  globalForStore.__ftmf_order_schema ??= sql`
    CREATE TABLE IF NOT EXISTS orders (
      id text PRIMARY KEY,
      amount_cents integer NOT NULL,
      description text NOT NULL,
      status text NOT NULL DEFAULT 'pending',
      created_at timestamptz NOT NULL DEFAULT now(),
      paid_at timestamptz,
      customer_name text,
      customer_email text,
      customer_phone text,
      context text,
      provider_slug text,
      provider_transaction_id text,
      paid_amount_cents integer,
      payment_method text,
      receipt_url text
    )`.then(
    () => sql`ALTER TABLE orders
      ADD COLUMN IF NOT EXISTS coupon text,
      ADD COLUMN IF NOT EXISTS full_amount_cents integer,
      ADD COLUMN IF NOT EXISTS balance_due_at timestamptz,
      ADD COLUMN IF NOT EXISTS balance_paid_at timestamptz,
      ADD COLUMN IF NOT EXISTS parent_id text,
      ADD COLUMN IF NOT EXISTS registro text`,
  ).then(() => sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS checkout_url text,
      ADD COLUMN IF NOT EXISTS rastro jsonb`)
    .catch((err: unknown) => {
      // Falha passageira não pode travar a instância: tenta de novo no próximo pedido.
      globalForStore.__ftmf_order_schema = undefined;
      throw err;
    });
  return globalForStore.__ftmf_order_schema;
}

type Row = Record<string, unknown>;
function fromRow(r: Row): Order {
  const s = (v: unknown) => (v == null ? undefined : String(v));
  const d = (v: unknown) =>
    v == null ? undefined : new Date(v as string).toISOString();
  return {
    id: String(r.id),
    amountCents: Number(r.amount_cents),
    description: String(r.description),
    status: r.status as OrderStatus,
    createdAt: d(r.created_at)!,
    paidAt: d(r.paid_at),
    customerName: s(r.customer_name),
    customerEmail: s(r.customer_email),
    customerPhone: s(r.customer_phone),
    context: s(r.context),
    providerSlug: s(r.provider_slug),
    providerTransactionId: s(r.provider_transaction_id),
    paidAmountCents:
      r.paid_amount_cents == null ? undefined : Number(r.paid_amount_cents),
    paymentMethod: s(r.payment_method),
    receiptUrl: s(r.receipt_url),
    coupon: s(r.coupon),
    fullAmountCents:
      r.full_amount_cents == null ? undefined : Number(r.full_amount_cents),
    balanceDueAt: d(r.balance_due_at),
    balancePaidAt: d(r.balance_paid_at),
    parentId: s(r.parent_id),
    registro: s(r.registro),
    checkoutUrl: s(r.checkout_url),
    rastro: (r.rastro as Rastro | null) ?? undefined,
  };
}

export type CreateOrderInput = {
  amountCents: number;
  description: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  context?: string;
  coupon?: string;
  fullAmountCents?: number;
  balanceDueAt?: string;
  parentId?: string;
  registro?: string;
  rastro?: Rastro;
};

export async function create(input: CreateOrderInput): Promise<Order> {
  const order: Order = {
    id: randomUUID(),
    amountCents: input.amountCents,
    description: input.description,
    status: "pending",
    createdAt: new Date().toISOString(),
    customerName: input.customerName,
    customerEmail: input.customerEmail,
    customerPhone: input.customerPhone,
    context: input.context,
    coupon: input.coupon,
    fullAmountCents: input.fullAmountCents,
    balanceDueAt: input.balanceDueAt,
    parentId: input.parentId,
    registro: input.registro,
    rastro: input.rastro,
  };
  if (sql) {
    await ensureSchema();
    await apagarRastrosVencidos();
    await sql`INSERT INTO orders (id, amount_cents, description, status, created_at, customer_name, customer_email, customer_phone, context, coupon, full_amount_cents, balance_due_at, parent_id, registro, rastro)
      VALUES (${order.id}, ${order.amountCents}, ${order.description}, 'pending', ${order.createdAt}, ${order.customerName ?? null}, ${order.customerEmail ?? null}, ${order.customerPhone ?? null}, ${order.context ?? null}, ${order.coupon ?? null}, ${order.fullAmountCents ?? null}, ${order.balanceDueAt ?? null}, ${order.parentId ?? null}, ${order.registro ?? null}, ${order.rastro ? JSON.stringify(order.rastro) : null}::jsonb)`;
  } else {
    mem.set(order.id, order);
  }
  console.log("[order:create]", order.id, input.amountCents, input.description);
  return order;
}

/** Apaga os dados de anúncio de um pedido (depois do envio à Meta). */
export async function apagarRastro(id: string): Promise<void> {
  if (!sql) {
    const o = mem.get(id);
    if (o) o.rastro = undefined;
    return;
  }
  await sql`UPDATE orders SET rastro = NULL WHERE id = ${id}`;
}

/** Permissão retirada: apaga os dados de anúncio de todos os pedidos deste navegador. */
export async function apagarRastrosDe({ fbp, fbc }: Pick<Rastro, "fbp" | "fbc">): Promise<void> {
  if (!sql) {
    for (const o of mem.values()) {
      if ((fbp && o.rastro?.fbp === fbp) || (fbc && o.rastro?.fbc === fbc)) o.rastro = undefined;
    }
    return;
  }
  await ensureSchema();
  await sql`UPDATE orders SET rastro = NULL
    WHERE rastro->>'fbp' = ${fbp ?? null} OR rastro->>'fbc' = ${fbc ?? null}`;
}

/** Inscrição não paga em 30 dias: apaga os dados de anúncio. Roda a cada inscrição nova. */
async function apagarRastrosVencidos(): Promise<void> {
  if (!sql) return;
  await sql`UPDATE orders SET rastro = NULL
    WHERE rastro IS NOT NULL AND created_at < now() - interval '30 days'`.catch((err: unknown) => {
    console.error("[order] rastros vencidos", err instanceof Error ? err.message : err);
  });
}

export async function get(id: string): Promise<Order | undefined> {
  if (!sql) return mem.get(id);
  await ensureSchema();
  const rows = (await sql`SELECT * FROM orders WHERE id = ${id}`) as Row[];
  return rows[0] ? fromRow(rows[0]) : undefined;
}

export async function list(context?: string): Promise<Order[]> {
  if (!sql) {
    return [...mem.values()].filter((o) => !context || o.context === context);
  }
  await ensureSchema();
  const rows = (context
    ? await sql`SELECT * FROM orders WHERE context = ${context} ORDER BY created_at DESC`
    : await sql`SELECT * FROM orders ORDER BY created_at DESC`) as Row[];
  return rows.map(fromRow);
}

/**
 * Vagas ocupadas: pedidos pagos + pendentes criados na última hora (o link de
 * pagamento aberto ainda pode ser pago). Pedidos de saldo não contam.
 */
export async function vagasOcupadas(
  context: string,
  now: Date = new Date(),
  /** Quem está comprando agora: os pendentes dela não contam contra ela. */
  comprador?: { email?: string; phone?: string },
): Promise<number> {
  const eu = new Set([comprador?.email?.toLowerCase(), comprador?.phone].filter(Boolean));
  const umaHoraAtras = now.getTime() - 60 * 60 * 1000;
  const inscricoes = (await list(context)).filter((o) => !o.parentId);
  // Quem voltou do checkout e reenviou o form tem vários pendentes: conta uma
  // pessoa só (por e-mail ou WhatsApp), e nenhuma se ela já pagou.
  const quem = (o: Order) => [o.customerEmail?.toLowerCase(), o.customerPhone].filter(Boolean) as string[];
  const pagos = inscricoes.filter((o) => o.status === "paid");
  const vistos = new Set(pagos.flatMap(quem));
  let pendentes = 0;
  for (const o of inscricoes) {
    if (o.status !== "pending" || new Date(o.createdAt).getTime() <= umaHoraAtras) continue;
    const ids = quem(o);
    if (ids.some((k) => eu.has(k))) continue;
    if (ids.length && ids.some((k) => vistos.has(k))) continue;
    ids.forEach((k) => vistos.add(k));
    pendentes++;
  }
  return pagos.length + pendentes;
}

/**
 * Saldo devedor em centavos (0 = quitado / sem sinal). `filhosPagos` = soma dos
 * pedidos-filho já pagos (parcelamento: várias parcelas por pedido).
 */
export function balanceCents(o: Order, filhosPagos = 0): number {
  // Só quem pagou o sinal deve saldo. amountCents (não paidAmountCents, que inclui juros).
  if (!o.fullAmountCents || o.status !== "paid" || o.balancePaidAt) return 0;
  return Math.max(0, o.fullAmountCents - o.amountCents - filhosPagos);
}

/** Soma dos pedidos-filho pagos de um pedido (parcelas/restante). */
export async function filhosPagos(parentId: string): Promise<number> {
  if (!sql) {
    return [...mem.values()]
      .filter((o) => o.parentId === parentId && o.status === "paid")
      .reduce((s, o) => s + o.amountCents, 0);
  }
  await ensureSchema();
  const rows = (await sql`SELECT COALESCE(SUM(amount_cents), 0)::int AS total
    FROM orders WHERE parent_id = ${parentId} AND status = 'paid'`) as { total: number }[];
  return rows[0]?.total ?? 0;
}

/** Total pago (entrada + parcelas) e saldo de um pedido. */
export async function situacao(o: Order): Promise<{ pagoCents: number; saldoCents: number }> {
  const filhos = await filhosPagos(o.id);
  return {
    pagoCents: o.status === "paid" ? o.amountCents + filhos : 0,
    saldoCents: balanceCents(o, filhos),
  };
}

export async function attachProviderSlug(
  id: string,
  slug: string | undefined,
  checkoutUrl?: string,
): Promise<void> {
  if (!sql) {
    const o = mem.get(id);
    if (o) Object.assign(o, { providerSlug: slug, checkoutUrl });
    return;
  }
  await sql`UPDATE orders SET provider_slug = ${slug ?? null}, checkout_url = ${checkoutUrl ?? null} WHERE id = ${id}`;
}

/** Link da InfinitePay não saiu: o pedido não segura vaga. */
export async function markFailed(id: string): Promise<void> {
  if (!sql) {
    const o = mem.get(id);
    if (o?.status === "pending") o.status = "failed";
    return;
  }
  await sql`UPDATE orders SET status = 'failed' WHERE id = ${id} AND status = 'pending'`;
}

/**
 * Parcela/restante aberta nos últimos 30 min, de qualquer valor: reaproveita o
 * link em vez de criar outro. Dois links pagáveis = risco de pagar a mais (a
 * InfinitePay não cancela link). Se pagar um valor menor, a página de sucesso
 * mostra o que ainda falta.
 */
export async function filhoPendente(
  parentId: string,
  now: Date = new Date(),
): Promise<Order | undefined> {
  const limite = now.getTime() - 30 * 60 * 1000;
  const filhos = sql
    ? ((await ensureSchema(),
      await sql`SELECT * FROM orders WHERE parent_id = ${parentId} AND status = 'pending'
        AND checkout_url IS NOT NULL
        ORDER BY created_at DESC`) as Row[]).map(fromRow)
    : [...mem.values()].filter(
        (o) => o.parentId === parentId && o.status === "pending" && o.checkoutUrl,
      );
  return filhos.find((o) => new Date(o.createdAt).getTime() > limite);
}

export type MarkPaidInput = {
  transactionId: string;
  paidAmountCents: number;
  method?: string;
  receiptUrl?: string;
};

/** Retorna o pedido só pra quem efetivamente o marcou como pago (evita e-mail duplicado). */
export async function markPaid(
  id: string,
  input: MarkPaidInput,
): Promise<Order | undefined> {
  const paidAt = new Date().toISOString();
  console.log("[order:paid]", id, input.paidAmountCents, input.method);
  if (!sql) {
    const o = mem.get(id);
    if (!o || o.status === "paid") return undefined;
    Object.assign(o, {
      status: "paid",
      paidAt,
      providerTransactionId: input.transactionId,
      paidAmountCents: input.paidAmountCents,
      paymentMethod: input.method,
      receiptUrl: input.receiptUrl,
    });
    const parent = o.parentId && mem.get(o.parentId);
    if (parent && !(await situacao(parent)).saldoCents) parent.balancePaidAt = paidAt;
    return o;
  }
  const rows = (await sql`UPDATE orders SET status = 'paid', paid_at = ${paidAt},
      provider_transaction_id = ${input.transactionId}, paid_amount_cents = ${input.paidAmountCents},
      payment_method = ${input.method ?? null}, receipt_url = ${input.receiptUrl ?? null}
    WHERE id = ${id} AND status <> 'paid' RETURNING *`) as Row[];
  const o = rows[0] ? fromRow(rows[0]) : undefined;
  // Quitado só quando as parcelas pagas cobrem o valor cheio.
  const parent = o?.parentId ? await get(o.parentId) : undefined;
  if (parent && !(await situacao(parent)).saldoCents) {
    await sql`UPDATE orders SET balance_paid_at = ${paidAt} WHERE id = ${parent.id}`;
  }
  return o;
}

/**
 * Desconto no saldo (ex.: R$50 por indicar alguém): entra como pedido-filho
 * "pago" de R$0 cobrado, então abate do saldo e a próxima parcela sai menor.
 */
export async function registrarDesconto(
  parent: Order,
  cents: number,
  motivo: string,
  now: Date = new Date(),
): Promise<{ ok: true; order: Order } | { ok: false; erro: string }> {
  if (parent.parentId || parent.status !== "paid") return { ok: false, erro: "pedido" };
  const { saldoCents } = await situacao(parent);
  if (!Number.isInteger(cents) || cents <= 0 || cents > saldoCents) return { ok: false, erro: "valor" };
  // Clique duplo / reenvio: um desconto por pedido a cada 2 minutos.
  const recentes = (await list(parent.context)).filter(
    (o) => o.parentId === parent.id && o.paymentMethod === "desconto"
      && now.getTime() - new Date(o.createdAt).getTime() < 2 * 60 * 1000,
  );
  if (recentes.length) return { ok: false, erro: "repetido" };
  const base = parent.description.replace(" · 50% (sinal)", "").replace(/ · parcela \d+\/\d+$/, "");
  const child = await create({
    amountCents: cents,
    description: `${base} · desconto (${motivo})`,
    context: parent.context,
    customerName: parent.customerName,
    customerEmail: parent.customerEmail,
    customerPhone: parent.customerPhone,
    parentId: parent.id,
  });
  const pago = await markPaid(child.id, { transactionId: `desconto:${child.id}`, paidAmountCents: 0, method: "desconto" });
  // Link de parcela aberto antes do desconto tem o valor velho: não reaproveitar.
  const aberto = await filhoPendente(parent.id, now);
  if (aberto) await markFailed(aberto.id);
  return pago ? { ok: true, order: pago } : { ok: false, erro: "pedido" };
}
