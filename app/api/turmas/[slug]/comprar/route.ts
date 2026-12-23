import { NextResponse, type NextRequest } from "next/server";

import { lerRastro } from "@/lib/meta-conversoes";
import { normalizePhone } from "@/models/infinitepay";
import * as notify from "@/models/notify";
import * as orderModel from "@/models/order";
import * as paymentModel from "@/models/payment";
import * as turmaModel from "@/models/turma";

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ slug: string }> },
) {
  const { slug } = await ctx.params;

  const turma = turmaModel.get(slug);
  if (!turma) {
    return NextResponse.json(
      { error: "turma_not_found" },
      { status: 404 },
    );
  }

  // Turma desmarcada/sem data prevista: bloqueia o checkout mesmo que algum
  // link/QR antigo aponte pra cá.
  if (turma.ativa === false) {
    return NextResponse.json(
      { error: "turma_inativa" },
      { status: 410 },
    );
  }

  // Pré-lançamento: página no ar só com lista de espera.
  if (turma.vendasAbertas === false) {
    return NextResponse.json(
      { error: "vendas_nao_abertas" },
      { status: 403 },
    );
  }

  // Recalcula o lote vigente no momento do clique — defensivo contra cache da
  // página (revalidate=3600). Se o usuário cliquei perto da virada de lote, o
  // valor cobrado é o atual, não o que estava na UI.
  const lote = turmaModel.getLoteVigente(turma);
  if (!lote) {
    return NextResponse.json(
      { error: "vendas_encerradas" },
      { status: 410 },
    );
  }

  const pagina = turmaModel.paginaInscricao(turma);
  const erro = (codigo: string) =>
    NextResponse.redirect(new URL(`${pagina}?erro=${codigo}`, req.url), 303);

  // Página intermediária (/turmas/[slug]/inscricao) manda nome/email/whats.
  // Botões antigos sem form continuam funcionando (campos vazios).
  const form = await req.formData().catch(() => null);
  const field = (k: string) => {
    const v = form?.get(k);
    return typeof v === "string" && v.trim() ? v.trim().slice(0, 140) : undefined;
  };
  const customer = {
    name: field("nome"),
    email: field("email"),
    phone: normalizePhone(field("whatsapp")),
  };
  if (form && (!customer.name || !customer.email || !customer.phone)) {
    return erro("campos");
  }
  // Mesma regra do pattern do form: celular BR com DDD (o 9 é inserido se faltar).
  if (form && !/^\d{2}9\d{8}$/.test(customer.phone!)) {
    return erro("whatsapp");
  }

  // Turma que fecha ao lotar: conta pagos + links abertos na última hora
  // (menos os do próprio comprador, que pode estar tentando de novo).
  // Ainda pode passar de 1–2 se alguém pagar um link com mais de 1h;
  // conferir em /admin/inscricoes.
  if (turma.fechaAoLotar) {
    const ocupadas = await orderModel
      .vagasOcupadas(`turma:${slug}`, new Date(), { email: customer.email, phone: customer.phone })
      .catch((err) => {
        console.error("[turmas/comprar] vagas failed", err instanceof Error ? err.message : err);
        return null;
      });
    if (ocupadas == null) return erro("checkout");
    if (ocupadas >= turma.vagas) return erro("esgotado");
  }

  // Turmas com categoria: estudante (penúltimo ou último ano, com matrícula)
  // ou profissional (com CREFITO). O registro fica no pedido para conferência.
  let categoria: turmaModel.Categoria | undefined;
  let registro: string | undefined;
  if (turma.exigeRegistro) {
    if (!form) return erro("registro");
    const r = lerRegistro(field, turma.qualquerAno);
    if (!r) return erro("registro");
    if (turma.autorizaImagem && field("autorizo") !== "sim") return erro("autorizo");
    categoria = r.categoria;
    registro = r.registro;
  }
  const valorCents = turmaModel.valorDoLote(lote, categoria);
  // Parcelamento próprio: entrada agora, resto pelo link do e-mail. Só aceita
  // inscrição parcelada até vencer a 1ª parcela.
  const querParcelado = !!turma.parcelas && field("pagamento") === "parcelado";
  if (querParcelado && !turmaModel.parcelamentoAberto(turma)) {
    return erro("parcelado_encerrado");
  }
  const parcela = querParcelado ? turmaModel.proximaParcela(turma, 0) : null;
  // À vista: preço especial até a data (cupom/indicação valem em cima dele).
  const avista = parcela ? null : turmaModel.avistaVigente(turma);
  const baseCents = avista?.valorCents ?? valorCents;

  const cupomCode = field("cupom");
  // Cupom e código de indicação valem só no pagamento integral.
  if (parcela && cupomCode) {
    return erro("cupom_parcelado");
  }
  const cupom = cupomCode
    ? turmaModel.aplicarCupom(turma, { ...lote, valorCents: baseCents }, cupomCode)
    : null;
  if (cupomCode && !cupom) {
    return erro("cupom");
  }
  const amountCents = parcela?.valorCents ?? cupom?.valorCents ?? baseCents;
  const sinal = !!cupom?.balanceDueAt;
  const description = `${turma.nome} · ${avista ? "à vista (preço especial)" : lote.nome}${
    categoria ? ` · ${categoria === "estudante" ? "estudante" : "profissional"}` : ""
  }${
    parcela
      ? ` · parcela ${parcela.numero}/${parcela.total}`
      : sinal
        ? " · 50% (sinal)"
        : cupom?.indicacao
          ? ` · indicação ${cupom.code}`
          : cupom
            ? ` · cupom ${cupom.code}`
            : ""
  }`;
  const ultimaParcela = turma.parcelas?.at(-1)?.ate;

  let orderId: string | undefined;
  try {
    const order = await orderModel.create({
      amountCents,
      description,
      context: `turma:${slug}`,
      coupon: cupom?.code,
      fullAmountCents: sinal ? baseCents : parcela ? valorCents : undefined,
      balanceDueAt: parcela ? ultimaParcela : cupom?.balanceDueAt,
      customerName: customer.name,
      customerEmail: customer.email,
      customerPhone: customer.phone,
      registro,
      rastro: lerRastro((n) => req.cookies.get(n)?.value, req.headers.get("user-agent")),
    });
    orderId = order.id;
    const link = await paymentModel.create({
      orderId: order.id,
      amountCents,
      description,
      customer,
    });
    await orderModel.attachProviderSlug(order.id, link.providerSlug, link.url);
    await notify.orderEvent("clicked", order);
    return NextResponse.redirect(link.url, 303);
  } catch (err) {
    // Banco ou InfinitePay fora: volta pro form com aviso (nunca JSON cru pro aluno).
    const message = err instanceof Error ? err.message : "unknown_error";
    console.error("[turmas/comprar] checkout failed", message);
    if (orderId) await orderModel.markFailed(orderId).catch(() => {});
    return erro("checkout");
  }
}

const ANOS: Record<string, string> = {
  penultimo: "penúltimo ano",
  ultimo: "último ano",
};
/** Só em turmas com `qualquerAno`. */
const ANO_ANTERIOR = "1º ao 3º ano";

function lerRegistro(
  field: (k: string) => string | undefined,
  qualquerAno?: boolean,
): { categoria: turmaModel.Categoria; registro: string } | null {
  const categoria = field("categoria");
  if (categoria === "estudante") {
    const instituicao = field("instituicao");
    const a = field("ano") ?? "";
    const ano = ANOS[a] ?? (qualquerAno && a === "anterior" ? ANO_ANTERIOR : undefined);
    const matricula = field("matricula");
    if (!instituicao || !ano || !matricula || !/\d/.test(matricula)) return null;
    return {
      categoria,
      registro: `Estudante · ${instituicao} · ${ano} · matrícula ${matricula}`,
    };
  }
  if (categoria === "profissional") {
    const crefito = field("crefito");
    // CREFITO tem região e número (ex.: 3/321383-F); aceita formatos variados com ao menos 4 dígitos.
    if (!crefito || (crefito.match(/\d/g) ?? []).length < 4) return null;
    return { categoria, registro: `Profissional · CREFITO ${crefito}` };
  }
  return null;
}
