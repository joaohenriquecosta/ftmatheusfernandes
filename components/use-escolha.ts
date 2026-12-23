"use client";

import { useSyncExternalStore } from "react";

import { assinarEscolha, type Escolha, escolhaAtual, pedePrivacidade } from "@/lib/consentimento";

/** `undefined` no servidor e na hidratação; `perguntar` quando ainda não houve escolha. */
export function useEscolha(): Escolha | "perguntar" | undefined {
  return useSyncExternalStore(
    assinarEscolha,
    () => escolhaAtual() ?? (pedePrivacidade() ? "nao" : "perguntar"),
    () => undefined,
  );
}
