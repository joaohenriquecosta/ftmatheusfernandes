/**
 * Pixel da Meta. O ID é público por natureza, mas vem de env para que sem ele
 * (dev, preview) nada seja carregado nem enviado.
 */
export const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() ?? "";

type Dados = Record<string, string | number>;
type Fbq = (cmd: string, ...args: unknown[]) => void;

// Lista fechada: o pixel manda a URL inteira da página para a Meta. Ficam de
// fora /admin (token na URL), /inscricao/<id> (o id abre o pedido),
// /certificados (dados de aluno), plano interno e pagamento avulso.
const PAGINAS = new Set([
  "/",
  "/joelho",
  "/joelho/inscricao",
  "/turmas/dry-needling",
  "/turmas/dry-needling/inscricao",
]);

export function paginaRastreada(pathname: string): boolean {
  return PAGINAS.has(pathname);
}

/** Evento padrão da Meta, só nas páginas rastreadas. Nunca passar nome, e-mail ou telefone. */
export function evento(nome: string, dados?: Dados): void {
  if (!PIXEL_ID || !paginaRastreada(window.location.pathname)) return;
  const { fbq } = window as unknown as { fbq?: Fbq };
  try {
    fbq?.("track", nome, dados ?? {});
  } catch {
    // Script de terceiro (ou o substituto de um bloqueador) nunca derruba a página.
  }
}

/** `true` só na primeira vez neste navegador (recarregar não conta de novo). */
export function primeiraVez(chave: string): boolean {
  try {
    const k = `meta-pixel:${chave}`;
    if (localStorage.getItem(k)) return false;
    localStorage.setItem(k, "1");
  } catch {
    // Armazenamento bloqueado: melhor contar do que perder o evento.
  }
  return true;
}

const cookie = (nome: string) =>
  document.cookie.split("; ").find((c) => c.startsWith(`${nome}=`))?.slice(nome.length + 1);

/**
 * Compra confirmada, enviada direto ao endpoint /tr (o mesmo do <noscript>
 * oficial) em vez do fbq: assim a URL informada é fixa e o id do pedido, que
 * dá acesso à página dele, não sai do site.
 */
export function compra(eventId: string, valorCents: number, curso: string): void {
  if (!PIXEL_ID || !primeiraVez(`compra:${eventId}`)) return;
  const q = new URLSearchParams({
    id: PIXEL_ID,
    ev: "Purchase",
    dl: `${window.location.origin}/inscricao/sucesso`,
    ts: String(Date.now()),
    eid: eventId,
    "cd[value]": (valorCents / 100).toFixed(2),
    "cd[currency]": "BRL",
    "cd[content_name]": curso,
    noscript: "1",
  });
  // Cookies do próprio pixel: ligam a compra ao clique no anúncio.
  for (const [param, nome] of [["fbp", "_fbp"], ["fbc", "_fbc"]]) {
    const v = cookie(nome);
    if (v) q.set(param, v);
  }
  new Image().src = `https://www.facebook.com/tr/?${q}`;
}
