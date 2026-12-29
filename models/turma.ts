export type Lote = {
  nome: string;
  prazo: string;
  /** Valor cheio (profissional, ou único quando a turma não tem categorias). */
  valorCents: number;
  /** Valor para estudantes, quando a turma tem categorias. */
  valorEstudanteCents?: number;
  endsAt: string;
};

export type Categoria = "estudante" | "profissional";

export type Turma = {
  slug: string;
  /**
   * Turma aberta a vendas. Ausente = ativa (compatibilidade). Quando `false`,
   * a turma está desmarcada (sem data prevista) e o checkout é bloqueado.
   */
  ativa?: boolean;
  nome: string;
  cidade: string;
  uf: string;
  local: string;
  datas: string;
  cargaHoraria: string;
  vagas: number;
  lotes: Lote[];
  /** `false` = pré-lançamento: página no ar com lista de espera, checkout fechado. */
  vendasAbertas?: boolean;
  /** Pede matrícula (estudante) ou CREFITO (profissional) e cobra por categoria. */
  exigeRegistro?: boolean;
  /** Página do formulário de inscrição (padrão: /turmas/<slug>/inscricao). */
  paginaInscricao?: string;
  /** Aceita estudante de qualquer ano (padrão: só penúltimo e último ano). */
  qualquerAno?: boolean;
  /** Fecha o checkout quando as vagas acabam (pagos + pendentes da última hora). */
  fechaAoLotar?: boolean;
  /** Exige autorizar uso de imagem/voz nas gravações (curso gravado). */
  autorizaImagem?: boolean;
  /**
   * Parcelamento próprio (Pix/cartão por parcela, sem juros). A soma deve dar
   * o valor do lote. Na inscrição paga a 1ª + as já vencidas; o resto pelo
   * link "pagar próxima parcela" (/api/pedidos/<id>/saldo).
   */
  parcelas?: Parcela[];
  /**
   * Preço especial à vista (pagamento integral) até `ate`. Cupom e código de
   * indicação valem em cima dele. Depois do prazo volta o valor do lote.
   */
  avista?: { valorCents: number; ate: string };
};

export type Parcela = { valorCents: number; ate: string };

const TURMAS: Record<string, Turma> = {
  "sao-carlos": {
    slug: "sao-carlos",
    // Desmarcada — sem data prevista. Mantida aqui só pra facilitar a remarcação
    // (reativar = `ativa: true` + atualizar datas/lotes).
    ativa: false,
    nome: "Terapias Manuais Modernas — São Carlos",
    cidade: "São Carlos",
    uf: "SP",
    local: "Multfisio · Vila Prado",
    datas: "20, 21, 27 e 28 de junho de 2026",
    cargaHoraria: "36h",
    vagas: 20,
    lotes: [
      {
        nome: "Lote 1 · promocional",
        prazo: "até 24 de Maio · 23h59",
        valorCents: 69999,
        endsAt: "2026-05-24T23:59:59-03:00",
      },
      {
        nome: "Lote 2",
        prazo: "até 31 de Maio · 23h59",
        valorCents: 79999,
        endsAt: "2026-05-31T23:59:59-03:00",
      },
      {
        nome: "Lote 3",
        prazo: "até 7 de Junho · 23h59",
        valorCents: 89999,
        endsAt: "2026-06-07T23:59:59-03:00",
      },
      {
        nome: "Lote 4",
        prazo: "até 14 de Junho · 23h59",
        valorCents: 99999,
        endsAt: "2026-06-14T23:59:59-03:00",
      },
      {
        nome: "Lote final",
        prazo: "até o início do curso",
        valorCents: 109999,
        endsAt: "2026-06-20T08:00:00-03:00",
      },
    ],
  },
  uberaba: {
    slug: "uberaba",
    nome: "Terapias Manuais Modernas — Uberaba",
    cidade: "Uberaba",
    uf: "MG",
    local: "Centro Educacional · UFTM",
    datas: "16 e 17 de Maio de 2026",
    cargaHoraria: "16h",
    vagas: 30,
    lotes: [
      {
        nome: "Lote 2",
        prazo: "até 30/04 ou até esgotar",
        valorCents: 35000,
        endsAt: "2026-04-30T23:59:59-03:00",
      },
    ],
  },
  // Turma de novembro/2026 (encerrada). Mantida para os pedidos e e-mails antigos.
  "dry-needling": {
    slug: "dry-needling",
    ativa: false,
    nome: "Curso de Dry Needling — São Carlos",
    cidade: "São Carlos",
    uf: "SP",
    local: "Clínica Aviven · Centro",
    datas: "14 e 15 de Novembro de 2026",
    cargaHoraria: "30h", // 20h presenciais + 10h de prática supervisionada
    vagas: 0, // vagas limitadas, número não divulgado
    lotes: [
      {
        nome: "Inscrição",
        prazo: "até o início do curso",
        valorCents: 50000,
        endsAt: "2026-11-14T08:00:00-03:00",
      },
    ],
  },
  "dry-needling-2027": {
    slug: "dry-needling-2027",
    nome: "Curso de Dry Needling — São Carlos",
    cidade: "São Carlos",
    uf: "SP",
    local: "Clínica Aviven · Centro",
    datas: "27 e 28 de Fevereiro de 2027",
    // 20h no fim de semana + 10h de prática supervisionada com o Matheus (Acórdão COFFITO 481: mín. 30h).
    cargaHoraria: "30h",
    vagas: 8, // limite do espaço atual
    fechaAoLotar: true,
    exigeRegistro: true,
    qualquerAno: true,
    paginaInscricao: "/turmas/dry-needling/inscricao",
    lotes: [
      {
        nome: "Inscrição",
        prazo: "até o início do curso",
        valorCents: 65000,
        endsAt: "2027-02-27T08:00:00-03:00",
      },
    ],
    // R$650 em 3x (decidido em 2026-12-11; 1ª parcela estendida de 27/12 para 31/12 em 2026-12-29).
    parcelas: [
      { valorCents: 22500, ate: "2026-12-31T23:59:59-03:00" },
      { valorCents: 22500, ate: "2027-01-27T23:59:59-03:00" },
      { valorCents: 20000, ate: "2027-02-27T08:00:00-03:00" },
    ],
    // R$600 à vista até o fim do ano; soma com o cashback de indicação (decidido em 2026-12-22).
    avista: { valorCents: 60000, ate: "2026-12-31T23:59:59-03:00" },
  },
  joelho: {
    slug: "joelho",
    autorizaImagem: true,
    nome: "Curso Joelho no Esporte — São Carlos",
    cidade: "São Carlos",
    uf: "SP",
    local: "Local a confirmar",
    datas: "10 e 11 de Abril de 2027",
    cargaHoraria: "20h",
    vagas: 15,
    vendasAbertas: false,
    exigeRegistro: true,
    paginaInscricao: "/joelho/inscricao",
    lotes: [
      {
        nome: "Lote 1",
        prazo: "até 10 de Janeiro · 23h59",
        valorCents: 54000,
        valorEstudanteCents: 39000,
        endsAt: "2027-01-10T23:59:59-03:00",
      },
      {
        nome: "Lote 2",
        prazo: "até 28 de Fevereiro · 23h59",
        valorCents: 62000,
        valorEstudanteCents: 44000,
        endsAt: "2027-02-28T23:59:59-03:00",
      },
      {
        nome: "Lote 3",
        prazo: "até 7 de Abril · 23h59",
        valorCents: 69000,
        valorEstudanteCents: 49000,
        endsAt: "2027-04-07T23:59:59-03:00",
      },
    ],
  },
};

export function get(slug: string): Turma | undefined {
  return TURMAS[slug];
}

export function list(): Turma[] {
  return Object.values(TURMAS);
}

export function paginaInscricao(turma: Turma): string {
  return turma.paginaInscricao ?? `/turmas/${turma.slug}/inscricao`;
}

export function valorDoLote(lote: Lote, categoria?: Categoria): number {
  return categoria === "estudante" && lote.valorEstudanteCents != null
    ? lote.valorEstudanteCents
    : lote.valorCents;
}

export function getLoteVigente(turma: Turma, now: Date = new Date()): Lote | undefined {
  const ts = now.getTime();
  return turma.lotes.find((l) => new Date(l.endsAt).getTime() > ts);
}

/**
 * Inscrição parcelada aberta só até vencer a 1ª parcela. Quem já parcelou
 * segue pagando pelo link de saldo; isto só fecha a opção para novos alunos.
 */
export function parcelamentoAberto(turma: Turma, now: Date = new Date()): boolean {
  const p = turma.parcelas;
  return !!p?.length && now.getTime() <= new Date(p[0].ate).getTime();
}

/** Preço especial à vista vigente (centavos) ou null. */
export function avistaVigente(
  turma: Turma,
  now: Date = new Date(),
): { valorCents: number; ate: string } | null {
  const a = turma.avista;
  return a && now.getTime() <= new Date(a.ate).getTime() ? a : null;
}

const acumulado = (p: Parcela[], i: number) =>
  p.slice(0, i + 1).reduce((s, x) => s + x.valorCents, 0);

/**
 * Próxima cobrança de quem já pagou `pagoCents`: tudo o que já venceu ou, se
 * nada venceu, a próxima parcela. `null` = quitado (ou turma sem parcelas).
 * Na inscrição (`pagoCents` = 0) dá a entrada: 1ª parcela + as já vencidas.
 */
export function proximaParcela(
  turma: Turma,
  pagoCents: number,
  now: Date = new Date(),
): { valorCents: number; ate: string; numero: number; total: number } | null {
  const p = turma.parcelas ?? [];
  const k = p.findIndex((_, i) => acumulado(p, i) > pagoCents);
  if (k < 0) return null;
  const ultimaVencida = p.findLastIndex((x) => new Date(x.ate).getTime() < now.getTime());
  const fim = Math.max(k, Math.min(ultimaVencida, p.length - 1));
  return {
    valorCents: acumulado(p, fim) - pagoCents,
    ate: p[fim].ate,
    numero: fim + 1,
    total: p.length,
  };
}

// Cupons (secretos, não divulgados na página).
// - METADE: paga 50% agora (até 31/10), saldo até o início do curso.
// - INDICACAO: R$100 de desconto (Dry Needling: R$500 → R$400), pagamento integral.
//   Para quem fez o trabalho de indicação; vale até o início do curso.
// - EXALUNO: R$50 de desconto no curso de joelho para quem já fez curso ou mentoria
//   com o Matheus (conferência manual na lista de inscritos).
// - Códigos de indicação (CODIGOS_INDICACAO, abaixo): não dão desconto a quem
//   compra; servem para saber quem indicou. Quem indicou recebe o cashback
//   por fora (Pix), conferido em /admin/inscricoes.
type RegraCupom = {
  ate?: string;
  /** Restringe a turmas específicas; ausente = qualquer turma. */
  turmas?: string[];
} & ({ metade: true } | { descontoCents: number });

const CUPONS: Record<string, RegraCupom> = {
  METADE: { ate: "2026-10-31T23:59:59-03:00", metade: true },
  INDICACAO: { turmas: ["dry-needling"], descontoCents: 10000 },
  EXALUNO: { turmas: ["joelho"], descontoCents: 5000 },
};

/** balanceDueAt presente = pedido é sinal e falta saldo. */
export type Cupom = {
  code: string;
  valorCents: number;
  balanceDueAt?: string;
  /** Código de indicação: valor integral, gera cashback para quem indicou. */
  indicacao?: true;
};

/**
 * Códigos pessoais de indicação (4 caracteres, ex.: TN5T), só para pessoas
 * escolhidas pelos sócios. Quem usa paga o valor integral; quem indicou ganha
 * o cashback. Este repo é público: aqui só o código, nunca o nome da pessoa
 * (a relação código → pessoa fica no repo privado ftmatheus-gestao).
 * Gerar código novo: `node scripts/codigo-indicacao.mjs`.
 */
const CODIGOS_INDICACAO: Record<string, { turmas: string[] }> = {};

export const CASHBACK_INDICACAO_CENTS = 5000;

export function codigoIndicacao(
  turma: Turma,
  code: string,
  codigos: Record<string, { turmas: string[] }> = CODIGOS_INDICACAO,
): string | null {
  const c = code.trim().toUpperCase();
  return codigos[c]?.turmas.includes(turma.slug) ? c : null;
}

/** Retorna o valor a cobrar com o cupom, ou null se inválido/expirado. */
export function aplicarCupom(
  turma: Turma,
  lote: Lote,
  code: string,
  now: Date = new Date(),
): Cupom | null {
  const c = code.trim().toUpperCase();
  if (codigoIndicacao(turma, c)) return { code: c, valorCents: lote.valorCents, indicacao: true };
  const regra = CUPONS[c];
  if (!regra) return null;
  if (regra.ate && now.getTime() > new Date(regra.ate).getTime()) return null;
  if (regra.turmas && !regra.turmas.includes(turma.slug)) return null;
  // ponytail: início do curso = endsAt do último lote; criar campo `inicio` se divergir.
  const inicio = turma.lotes[turma.lotes.length - 1].endsAt;
  if ("metade" in regra) {
    return { code: c, valorCents: Math.ceil(lote.valorCents / 2), balanceDueAt: inicio };
  }
  return { code: c, valorCents: Math.max(0, lote.valorCents - regra.descontoCents) };
}
