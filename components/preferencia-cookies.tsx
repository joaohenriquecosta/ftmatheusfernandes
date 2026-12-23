"use client";

import { useEscolha } from "@/components/use-escolha";
import { escolher } from "@/lib/consentimento";

/** Controle da página de privacidade: desligado até a pessoa ligar. */
export function PreferenciaCookies() {
  const escolha = useEscolha();
  const ligado = escolha === "sim";
  return (
    <div className="mt-5 border border-[#1F4A33]/20 bg-[#F5F1E8] px-5 py-4">
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-5">
        <span className="text-[15px] font-semibold text-[#1F4A33]">
          Permitir cookies de anúncio da Meta
        </span>
        <input
          type="checkbox"
          checked={ligado}
          disabled={escolha === undefined}
          onChange={(e) => escolher(e.target.checked ? "sim" : "nao")}
          className="h-6 w-6 shrink-0 accent-[#1F4A33]"
        />
      </label>
      <p role="status" className="text-[13px] text-[#4A524C]">
        {ligado
          ? "Ligados. Desmarque quando quiser: vale na hora e apaga os cookies da Meta deste site."
          : "Desligados. Nada é enviado à Meta."}
      </p>
    </div>
  );
}
