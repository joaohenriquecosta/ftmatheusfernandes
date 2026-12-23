import { NextResponse, type NextRequest } from "next/server";

import { cookieMeta } from "@/lib/meta-conversoes";
import * as order from "@/models/order";

/**
 * Permissão de anúncio retirada: apaga o rastro das inscrições deste navegador
 * que ainda não foram pagas, senão a compra seria enviada à Meta depois. Quem
 * chama só alcança o próprio rastro, porque precisa saber o valor do cookie.
 */
export async function POST(req: NextRequest) {
  const corpo = (await req.json().catch(() => null)) as { fbp?: unknown; fbc?: unknown } | null;
  const fbp = cookieMeta(corpo?.fbp);
  const fbc = cookieMeta(corpo?.fbc);
  if (!fbp && !fbc) return new NextResponse(null, { status: 400 });
  try {
    await order.apagarRastrosDe({ fbp, fbc });
  } catch (err) {
    console.error("[privacidade] retirada falhou", err instanceof Error ? err.message : err);
    return new NextResponse(null, { status: 500 });
  }
  return new NextResponse(null, { status: 204 });
}
