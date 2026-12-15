import { NextResponse } from "next/server";
import { syncAuthorizedPayment, syncSubscription } from "@/lib/billing";
import { verifyWebhookSignature } from "@/lib/mercadopago";

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Avisos do Mercado Pago (configure em "Suas integrações > Webhooks" com os eventos
 * `subscription_preapproval` e `subscription_authorized_payment`).
 * O aviso só diz "algo mudou neste id": o estado real é sempre relido da API do Mercado Pago,
 * então um aviso falso não consegue liberar nem bloquear ninguém.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const body = (await request.json().catch(() => null)) as { type?: string; action?: string; data?: { id?: string | number } } | null;
  const dataId = url.searchParams.get("data.id") ?? (body?.data?.id !== undefined ? String(body.data.id) : null);
  const type = url.searchParams.get("type") ?? body?.type ?? url.searchParams.get("topic") ?? "";

  if (verifyWebhookSignature(request.headers, dataId) === false) {
    return NextResponse.json({ error: "Assinatura inválida." }, { status: 401 });
  }
  if (!dataId || !ID_RE.test(dataId)) return NextResponse.json({ ok: true });

  try {
    if (type === "subscription_preapproval") await syncSubscription(dataId);
    else if (type === "subscription_authorized_payment") await syncAuthorizedPayment(dataId);
  } catch (e) {
    console.error("[webhook mercadopago]", type, dataId, e);
    // Erro nosso: o Mercado Pago tenta de novo mais tarde.
    return NextResponse.json({ error: "Falha ao processar." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
