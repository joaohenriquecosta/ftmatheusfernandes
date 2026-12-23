"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { compra, evento, paginaRastreada, PIXEL_ID, primeiraVez } from "@/lib/meta-pixel";

type FbqStub = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: unknown;
  loaded: boolean;
  version: string;
  disablePushState: boolean;
};

/** Snippet oficial da Meta, carregado só quando uma página rastreada abre. */
function carregar() {
  const w = window as unknown as { fbq?: FbqStub; _fbq?: FbqStub };
  if (w.fbq) return;
  const fbq = ((...args: unknown[]) => {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  }) as FbqStub;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  // O PageView de cada navegação é nosso (abaixo), senão conta em dobro e
  // dispara também em página fora da lista.
  fbq.disablePushState = true;
  w.fbq = w._fbq = fbq;

  const s = document.createElement("script");
  s.async = true;
  s.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(s);

  // Sem eventos automáticos (cliques em botão e metadados de formulário).
  fbq("set", "autoConfig", false, PIXEL_ID);
  fbq("init", PIXEL_ID);
}

export function MetaPixel() {
  const pathname = usePathname();
  useEffect(() => {
    if (!PIXEL_ID || !paginaRastreada(pathname)) return;
    carregar();
    evento("PageView");
  }, [pathname]);
  return null;
}

/** Entrou na lista de espera (uma vez por curso, por navegador). */
export function MetaLead({ curso, slug }: { curso: string; slug: string }) {
  useEffect(() => {
    if (!PIXEL_ID) return;
    // Efeito de filho roda antes do <MetaPixel /> do layout.
    carregar();
    if (primeiraVez(`lead:${slug}`)) evento("Lead", { content_name: curso });
  }, [curso, slug]);
  return null;
}

/** Inscrição paga. `eventId` nunca é o id do pedido (ver lib/meta-pixel). */
export function MetaCompra(props: { eventId: string; valorCents: number; curso: string }) {
  const { eventId, valorCents, curso } = props;
  useEffect(() => compra(eventId, valorCents, curso), [eventId, valorCents, curso]);
  return null;
}
