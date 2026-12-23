"use client";

import { usePathname } from "next/navigation";

import { useEscolha } from "@/components/use-escolha";
import { escolher } from "@/lib/consentimento";
import { paginaRastreada, PIXEL_ID } from "@/lib/meta-pixel";

const BOTAO =
  "min-h-11 flex-1 border border-[#1F4A33] px-4 text-[13px] font-semibold text-[#1F4A33] transition-colors hover:bg-[#1F4A33] hover:text-[#FAF7F1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F4A33]";

/**
 * Só aparece onde há o que perguntar (páginas com pixel) e até a pessoa
 * escolher. Não bloqueia a página nem cobre o botão do WhatsApp. Recusar e
 * aceitar têm o mesmo peso, como recomenda o guia de cookies da ANPD.
 */
export function AvisoCookies() {
  const escolha = useEscolha();
  const pathname = usePathname();
  if (!PIXEL_ID || escolha !== "perguntar" || !paginaRastreada(pathname)) return null;
  return (
    <section
      aria-label="Cookies de anúncio"
      className="fixed bottom-5 left-4 z-30 w-[calc(100%-6.75rem)] max-w-[380px] border border-[#1F4A33]/20 bg-[#FAF7F1] p-4 text-[#1A1F1B] shadow-[0_8px_24px_rgba(31,74,51,0.18)] md:bottom-8 md:left-8 md:p-5"
    >
      <p className="text-[13px] leading-[1.55] text-[#4A524C]">
        Podemos usar cookies da Meta para medir e direcionar os anúncios dos
        cursos? O site funciona igual sem eles.{" "}
        <a href="/privacidade#cookies" className="text-[#1F4A33] underline underline-offset-2">
          Saiba mais
        </a>
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={BOTAO} onClick={() => escolher("nao")}>
          Recusar
        </button>
        <button type="button" className={BOTAO} onClick={() => escolher("sim")}>
          Aceitar
        </button>
      </div>
    </section>
  );
}
