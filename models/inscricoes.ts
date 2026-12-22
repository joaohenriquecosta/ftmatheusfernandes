import type { Order } from "./order";

// Organiza os pedidos do admin por pessoa (e-mail ou WhatsApp), para que
// tentativas repetidas de quem já pagou não pareçam inscrições novas.

export type Agrupado = {
  /** Pedidos pagos (inscrições e parcelas), na ordem original. */
  pagos: Order[];
  /** Uma linha por pessoa que tentou e não pagou: a tentativa mais recente. */
  naoConcluidos: (Order & { tentativas: number })[];
  /** Tentativas não pagas de quem já pagou, ou repetições de quem não pagou. */
  repetidos: Order[];
  /** Pessoas com mais de uma inscrição paga na mesma turma (conferir/estornar). */
  pagouMaisDeUmaVez: Set<string>;
  /** Chave de pessoa de cada pedido, para marcar linhas na tela. */
  pessoa: (o: Order) => string;
};

function chaves(o: Order): { email: string | null; fone: string | null } {
  const ctx = o.context ?? "";
  const email = o.customerEmail?.trim().toLowerCase();
  const fone = o.customerPhone?.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "").replace(/^0(?=\d{10,11}$)/, "");
  return { email: email ? `${ctx}|${email}` : null, fone: fone ? `${ctx}|${fone}` : null };
}

export function chavePessoa(o: Order): string {
  const k = chaves(o);
  return k.email ?? k.fone ?? `${o.context ?? ""}|${o.id}`;
}

export function agrupar(rows: Order[]): Agrupado {
  // E-mail e WhatsApp apontam para a mesma pessoa: une as duas chaves.
  const alias = new Map<string, string>();
  const raiz = (k: string): string => {
    let r = k;
    while (alias.has(r) && alias.get(r) !== r) r = alias.get(r)!;
    return r;
  };
  const unir = (a: string, b: string) => {
    const ra = raiz(a), rb = raiz(b);
    if (ra !== rb) alias.set(rb, ra);
  };
  for (const o of rows) {
    const { email, fone } = chaves(o);
    if (email && fone) unir(email, fone);
  }
  const pessoa = (o: Order) => raiz(chavePessoa(o));

  const pagos = rows.filter((o) => o.status === "paid");
  const quemPagou = new Map<string, number>();
  for (const o of pagos) if (!o.parentId) quemPagou.set(pessoa(o), (quemPagou.get(pessoa(o)) ?? 0) + 1);

  const repetidos: Order[] = [];
  const ultimo = new Map<string, Order & { tentativas: number }>();
  for (const o of rows) {
    if (o.status === "paid") continue;
    // Parcela/restante não paga, ou tentativa de quem já está inscrito.
    if (o.parentId || quemPagou.has(pessoa(o))) {
      repetidos.push(o);
      continue;
    }
    const k = pessoa(o);
    const atual = ultimo.get(k);
    if (!atual) ultimo.set(k, { ...o, tentativas: 1 });
    else if (o.createdAt > atual.createdAt) {
      repetidos.push(rows.find((r) => r.id === atual.id)!); // o pedido original, sem a contagem
      ultimo.set(k, { ...o, tentativas: atual.tentativas + 1 });
    } else {
      repetidos.push(o);
      atual.tentativas += 1;
    }
  }
  const naoConcluidos = [...ultimo.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const pagouMaisDeUmaVez = new Set([...quemPagou].filter(([, n]) => n > 1).map(([k]) => k));
  return { pagos, naoConcluidos, repetidos, pagouMaisDeUmaVez, pessoa };
}

/**
 * Taxa do cartão: a InfinitePay cobra do aluno o preço + taxa/juros
 * (paid_amount > amount) e repassa o preço. Então líquido = preço do pedido
 * e taxa = diferença. Pix não tem taxa.
 */
export function valores(o: Order): { cobradoCents: number; taxaCents: number; liquidoCents: number } {
  const cobradoCents = o.paidAmountCents ?? o.amountCents;
  const taxaCents = Math.max(0, cobradoCents - o.amountCents);
  return { cobradoCents, taxaCents, liquidoCents: cobradoCents - taxaCents };
}
