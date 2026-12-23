/**
 * Escolha sobre cookies de anúncio (LGPD). Sem "sim" explícito nada da Meta
 * carrega, e o servidor não guarda nem envia nada dela. A escolha fica em
 * cookie próprio para o servidor também poder conferir.
 */
export const COOKIE_ESCOLHA = "ftmf_anuncios";

/** Subir quando a finalidade mudar: todo mundo é perguntado de novo. */
const VERSAO = 1;
const VALIDADE_S = 180 * 24 * 60 * 60;
const EVENTO = "ftmf:escolha";

export type Escolha = "sim" | "nao";

/** Lê o valor do cookie: `sim.1.1798000000` (escolha, versão, quando). */
export function lerEscolha(valor?: string): { escolha: Escolha; em: string } | undefined {
  const m = /^(sim|nao)\.(\d{1,3})\.(\d{10})$/.exec(valor ?? "");
  if (!m || Number(m[2]) !== VERSAO) return undefined;
  return { escolha: m[1] as Escolha, em: new Date(Number(m[3]) * 1000).toISOString() };
}

// --- Navegador ---

export function escolhaAtual(): Escolha | undefined {
  const par = document.cookie.split("; ").find((c) => c.startsWith(`${COOKIE_ESCOLHA}=`));
  return lerEscolha(par?.slice(COOKIE_ESCOLHA.length + 1))?.escolha;
}

export function escolher(escolha: Escolha): void {
  const valor = `${escolha}.${VERSAO}.${Math.floor(Date.now() / 1000)}`;
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${COOKIE_ESCOLHA}=${valor}; Path=/; Max-Age=${VALIDADE_S}; SameSite=Lax${secure}`;
  window.dispatchEvent(new Event(EVENTO));
}

/** Avisa quando a escolha muda, inclusive em outra aba ou ao voltar no histórico. */
export function assinarEscolha(avisar: () => void): () => void {
  window.addEventListener(EVENTO, avisar);
  window.addEventListener("pageshow", avisar);
  document.addEventListener("visibilitychange", avisar);
  return () => {
    window.removeEventListener(EVENTO, avisar);
    window.removeEventListener("pageshow", avisar);
    document.removeEventListener("visibilitychange", avisar);
  };
}

/** Navegador configurado para não ser rastreado (Global Privacy Control): vale como "não". */
export function pedePrivacidade(): boolean {
  return (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}
