import { NextResponse, type NextRequest } from "next/server";

import { adminAutorizado } from "@/lib/admin-acesso";
import * as orderModel from "@/models/order";

// Formulário do /admin/inscricoes: aplica um desconto no saldo de um aluno.
export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  const token = String(form?.get("token") ?? "");
  if (!adminAutorizado(token)) return new NextResponse("not found", { status: 404 });

  const turma = String(form?.get("turma") ?? "");
  const volta = new URL("/admin/inscricoes", request.url);
  volta.searchParams.set("token", token);
  if (turma) volta.searchParams.set("turma", turma);

  const pedido = String(form?.get("pedido") ?? "");
  const reais = Number(String(form?.get("valor") ?? "").replace(/\./g, "").replace(",", "."));
  const cents = Math.round(reais * 100);
  const motivo = String(form?.get("motivo") ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 80) || "desconto";

  const parent = pedido ? await orderModel.get(pedido) : undefined;
  const r = parent
    ? await orderModel.registrarDesconto(parent, cents, motivo)
    : { ok: false as const, erro: "pedido" };
  volta.searchParams.set(r.ok ? "ok" : "erro", r.ok ? "desconto" : r.erro);
  return NextResponse.redirect(volta, 303);
}
