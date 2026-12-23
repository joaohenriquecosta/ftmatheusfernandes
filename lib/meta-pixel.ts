import { escolhaAtual } from "@/lib/consentimento";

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

/** Evento padrão da Meta, só nas páginas rastreadas e com aceite. Nunca passar nome, e-mail ou telefone. */
export function evento(nome: string, dados?: Dados): void {
  if (!PIXEL_ID || escolhaAtual() !== "sim" || !paginaRastreada(window.location.pathname)) return;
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

// O que o script da Meta grava no localStorage, além dos cookies.
const DA_META = ["lastExternalReferrer", "lastExternalReferrerTime", "multiFbc"];

/** Para o pixel (se já carregou) e apaga o que ele guardou aqui e nas inscrições não pagas. */
export function limparMeta(): void {
  const { fbq } = window as unknown as { fbq?: Fbq };
  try {
    fbq?.("consent", "revoke");
  } catch {
    // Mesmo caso de evento().
  }
  const ler = (nome: string) =>
    document.cookie.split("; ").find((c) => c.startsWith(`${nome}=`))?.slice(nome.length + 1);
  const fbp = ler("_fbp");
  const fbc = ler("_fbc");
  if (fbp || fbc) {
    // Os valores vão no corpo porque os cookies somem logo abaixo.
    fetch("/api/privacidade/retirar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fbp, fbc }),
      keepalive: true,
    }).catch(() => {});
  }
  const host = window.location.hostname.replace(/^www\./, "");
  for (const nome of ["_fbp", "_fbc"]) {
    for (const dominio of ["", `; Domain=${host}`]) {
      document.cookie = `${nome}=; Path=/; Max-Age=0${dominio}`;
    }
  }
  try {
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith("meta-pixel:") || DA_META.includes(k)) localStorage.removeItem(k);
    }
  } catch {
    // Armazenamento bloqueado: não há o que apagar.
  }
}
