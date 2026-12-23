import { after, NextResponse, type NextRequest } from "next/server";

import { enviarCompra } from "@/lib/meta-conversoes";
import * as infinitepay from "@/models/infinitepay";
import * as notify from "@/models/notify";
import * as order from "@/models/order";
import * as payment from "@/models/payment";

export async function POST(request: NextRequest) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return new NextResponse("invalid json", { status: 400 });
  }

  const webhook = infinitepay.parseWebhook(raw);
  if (!webhook) {
    console.warn("[webhook:infinitepay] unrecognized payload", raw);
    return new NextResponse("bad payload", { status: 400 });
  }

  const existing = await order.get(webhook.order_nsu);
  if (!existing) {
    console.warn("[webhook:infinitepay] unknown order", webhook.order_nsu);
    return new NextResponse("ok", { status: 200 });
  }
  if (existing.status === "paid") {
    return new NextResponse("ok", { status: 200 }); // idempotente
  }

  try {
    const status = await payment.verify({
      orderId: webhook.order_nsu,
      transactionId: webhook.transaction_nsu,
      slug: webhook.invoice_slug,
    });

    if (!status.paid) {
      console.warn("[webhook:infinitepay] verify says not paid", webhook.order_nsu);
      return new NextResponse("ok", { status: 200 });
    }

    const paid = await order.markPaid(webhook.order_nsu, {
      transactionId: webhook.transaction_nsu,
      paidAmountCents: status.paidAmountCents,
      method: status.method,
      receiptUrl: webhook.receipt_url,
    });
    if (paid) {
      after(() => enviarCompra(paid));
      await Promise.all([notify.orderEvent("paid", paid), notify.customerPaid(paid)]);
    }

    return new NextResponse("ok", { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown";
    console.error("[webhook:infinitepay] verify failed", message);
    return new NextResponse("error", { status: 500 });
  }
}
