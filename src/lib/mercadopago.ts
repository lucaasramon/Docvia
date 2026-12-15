import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

// Cliente mínimo da API de Assinaturas do Mercado Pago (POST/GET/PUT /preapproval).
// Docs: https://www.mercadopago.com.br/developers/pt/docs/subscriptions/overview

const API = "https://api.mercadopago.com";

export class MercadoPagoError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export function isMercadoPagoConfigured() {
  return Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN);
}

async function mp<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!token) throw new MercadoPagoError("O pagamento ainda não está configurado neste servidor (MERCADOPAGO_ACCESS_TOKEN).", 503);
  const method = init.method ?? "GET";
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(method === "POST" ? { "X-Idempotency-Key": randomUUID() } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // resposta sem JSON
  }
  if (!res.ok) {
    const d = data as { message?: string; error?: string; cause?: { description?: string }[] } | null;
    const detail = d?.cause?.[0]?.description ?? d?.message ?? d?.error ?? `HTTP ${res.status}`;
    console.error("[mercadopago]", method, path, res.status, text.slice(0, 500));
    throw new MercadoPagoError(`Mercado Pago: ${detail}`, res.status);
  }
  return data as T;
}

export type MpPreapproval = {
  id: string;
  status: string; // pending | authorized | paused | cancelled
  reason?: string;
  external_reference?: string;
  payer_email?: string;
  init_point?: string;
  next_payment_date?: string | null;
  auto_recurring?: { frequency: number; frequency_type: string; transaction_amount: number; currency_id: string };
  summarized?: { last_charged_date?: string | null; last_charged_amount?: number | null };
};

/** Cria a assinatura "pendente": devolve o link (init_point) onde a pessoa informa o cartão. */
export function createPreapproval(params: {
  reason: string;
  externalReference: string;
  payerEmail: string;
  amount: number;
  cycle: "MENSAL" | "ANUAL";
  backUrl: string;
}) {
  return mp<MpPreapproval>("/preapproval", {
    method: "POST",
    body: {
      reason: params.reason,
      external_reference: params.externalReference,
      payer_email: params.payerEmail,
      back_url: params.backUrl,
      status: "pending",
      auto_recurring: {
        frequency: params.cycle === "ANUAL" ? 12 : 1,
        frequency_type: "months",
        transaction_amount: params.amount,
        currency_id: "BRL",
      },
    },
  });
}

export function getPreapproval(id: string) {
  return mp<MpPreapproval>(`/preapproval/${encodeURIComponent(id)}`);
}

/** Cancela a assinatura. A documentação grafa o status de duas formas, então tenta as duas. */
export async function cancelPreapproval(id: string) {
  try {
    return await mp<MpPreapproval>(`/preapproval/${encodeURIComponent(id)}`, { method: "PUT", body: { status: "cancelled" } });
  } catch (e) {
    if (e instanceof MercadoPagoError && e.status === 400) {
      return mp<MpPreapproval>(`/preapproval/${encodeURIComponent(id)}`, { method: "PUT", body: { status: "canceled" } });
    }
    throw e;
  }
}

export type MpAuthorizedPayment = {
  id: number | string;
  preapproval_id?: string;
  status?: string; // scheduled | processed | recycling | cancelled
  payment?: { status?: string; status_detail?: string };
  debit_date?: string;
};

export function getAuthorizedPayment(id: string) {
  return mp<MpAuthorizedPayment>(`/authorized_payments/${encodeURIComponent(id)}`);
}

/** Estado do Mercado Pago -> estado da assinatura no Docvia. */
export function mapStatus(mpStatus: string): "PENDENTE" | "ATIVA" | "PAUSADA" | "CANCELADA" {
  switch (mpStatus) {
    case "authorized":
      return "ATIVA";
    case "paused":
      return "PAUSADA";
    case "cancelled":
    case "canceled":
      return "CANCELADA";
    default:
      return "PENDENTE";
  }
}

/**
 * Confere a assinatura (HMAC-SHA256) do webhook, como descrito na documentação:
 * manifest = "id:<data.id>;request-id:<x-request-id>;ts:<ts>;", chave = segredo do webhook.
 * Sem segredo configurado devolve `null` (não dá para conferir). O conteúdo do aviso nunca é
 * usado como verdade: o estado sempre é relido da API do Mercado Pago.
 */
export function verifyWebhookSignature(headers: Headers, dataId: string | null): boolean | null {
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  if (!secret) return null;
  const signature = headers.get("x-signature");
  if (!signature) return false;
  const parts = Object.fromEntries(
    signature.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    }),
  );
  if (!parts.ts || !parts.v1) return false;
  let manifest = "";
  if (dataId) manifest += `id:${dataId.toLowerCase()};`;
  const requestId = headers.get("x-request-id");
  if (requestId) manifest += `request-id:${requestId};`;
  manifest += `ts:${parts.ts};`;
  const expected = createHmac("sha256", secret).update(manifest).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(parts.v1);
  return a.length === b.length && timingSafeEqual(a, b);
}
