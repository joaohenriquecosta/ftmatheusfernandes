import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DevCredit } from "@/components/dev-credit";
import { FormInscricao } from "@/components/form-inscricao";
import * as orderModel from "@/models/order";
import * as turmaModel from "@/models/turma";

export const metadata: Metadata = {
  title: "Inscrição — Curso de Dry Needling · São Carlos",
  robots: { index: false },
};

const FRAUNCES = "var(--font-fraunces), Georgia, serif";
const SLUG = "dry-needling-2027";

export default async function InscricaoPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const { erro } = await searchParams;
  const turma = turmaModel.get(SLUG);
  const lote = turma && turmaModel.getLoteVigente(turma);
  if (!turma || !lote) notFound();
  const esgotado =
    turma.fechaAoLotar &&
    (await orderModel.vagasOcupadas(`turma:${SLUG}`)) >= turma.vagas;

  const dia = (iso: string) =>
    new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });
  const brl = (c: number) =>
    (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const parcelado = turmaModel.parcelamentoAberto(turma);
  const avista = turmaModel.avistaVigente(turma);
  const valorAVista = (cat: turmaModel.Categoria) =>
    brl(avista?.valorCents ?? turmaModel.valorDoLote(lote, cat));

  return (
    <main className="min-h-screen bg-[#FAF7F1] px-6 py-16 text-[#1A1F1B] md:px-12 md:py-24">
      <div className="mx-auto max-w-[640px]">
        <Link
          href="/turmas/dry-needling"
          className="mb-10 inline-block text-[11px] font-medium tracking-[0.18em] text-[#4A524C] uppercase transition-colors hover:text-[#1F4A33]"
        >
          ← Voltar ao curso
        </Link>
        <div className="relative border border-[#1F4A33]/15 bg-[#F5F1E8] shadow-[0_2px_0_rgba(31,74,51,0.04),0_24px_60px_-30px_rgba(31,74,51,0.25)]">
          <div className="absolute inset-x-0 top-0 h-0.5 bg-[#1F4A33]" />
          <div className="px-7 pt-10 pb-10 md:px-12 md:pt-14 md:pb-12">
            <div className="mb-3 inline-flex items-center gap-3 text-[10px] font-semibold tracking-[0.32em] text-[#E89B3C] uppercase">
              <span className="h-px w-7 bg-[#E89B3C]" />
              <span>Inscrição</span>
            </div>
            <h1
              className="mb-8 text-[clamp(32px,5vw,52px)] leading-[0.98] tracking-[-0.02em] text-[#1F4A33]"
              style={{ fontFamily: FRAUNCES }}
            >
              Quase <em className="font-light text-[#E89B3C] italic">lá.</em>
            </h1>
            {esgotado ? (
              <p className="border-l-2 border-[#E89B3C] pl-4 text-[15px] leading-[1.6] text-[#4A524C]">
                As {turma.vagas} vagas desta turma foram preenchidas. Fale com a
                gente no{" "}
                <a
                  href="https://wa.me/5516991167474?text=Ol%C3%A1!%20Quero%20entrar%20na%20lista%20de%20espera%20do%20Dry%20Needling."
                  className="text-[#1F4A33] underline underline-offset-2"
                >
                  WhatsApp
                </a>{" "}
                para entrar na lista de espera.
              </p>
            ) : (
              <FormInscricao
                action={`/api/turmas/${SLUG}/comprar`}
                erro={erro}
                curso={turma.nome}
                datas={turma.datas}
                onde={`${turma.local} · ${turma.cidade}/${turma.uf}`}
                lote={avista ? `À vista até ${dia(avista.ate)}` : lote.nome}
                valorEstudante={valorAVista("estudante")}
                valorProfissional={valorAVista("profissional")}
                avistaNota={
                  avista
                    ? `Preço especial até ${dia(avista.ate)} (de ${brl(lote.valorCents)})`
                    : undefined
                }
                qualquerAno={turma.qualquerAno}
                autorizaImagem={turma.autorizaImagem}
                parcelas={parcelado ? turma.parcelas?.map((p) => ({
                  valor: brl(p.valorCents),
                  ate: dia(p.ate),
                })) : undefined}
                totalParcelado={brl(lote.valorCents)}
                entrada={brl(turmaModel.proximaParcela(turma, 0)?.valorCents ?? 0)}
              />
            )}
          </div>
        </div>
        <DevCredit />
      </div>
    </main>
  );
}
