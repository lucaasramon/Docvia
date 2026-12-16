import "server-only";
import { cache } from "react";
import { db } from "./db";
import { appUrl } from "./mail";
import { cancelPreapproval, createPreapproval, getAuthorizedPayment, getPreapproval, mapStatus } from "./mercadopago";
import { PLANS, type PlanKey } from "./plans";

export type Cycle = "MENSAL" | "ANUAL";
export type PayablePlan = Exclude<PlanKey, "EMPRESARIAL">;

export const CYCLE_LABELS: Record<Cycle, string> = { MENSAL: "Mensal", ANUAL: "Anual" };
export const SUBSCRIPTION_STATUS = {
  PENDENTE: { label: "Aguardando pagamento", className: "bg-amber-50 text-amber-800 ring-amber-200" },
  ATIVA: { label: "Ativa", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  PAUSADA: { label: "Pagamento com problema", className: "bg-rose-50 text-rose-700 ring-rose-200" },
  CANCELADA: { label: "Cancelada", className: "bg-slate-100 text-slate-600 ring-slate-200" },
} as const;

export function priceOf(plan: PayablePlan, cycle: Cycle) {
  const price = PLANS[plan].price!;
  return cycle === "ANUAL" ? price.yearly : price.monthly;
}

/**
 * Para onde o Mercado Pago devolve a pessoa. Ele só aceita https público (localhost é recusado).
 * Em desenvolvimento usa um endereço provisório: depois de pagar, a pessoa abre /contratar/retorno
 * no próprio computador, que confere o pagamento direto na API.
 */
async function paymentReturnUrl() {
  const url = `${await appUrl()}/contratar/retorno`;
  if (url.startsWith("https://")) return url;
  if (process.env.NODE_ENV !== "production") return "https://www.mercadopago.com.br";
  throw new Error("Defina APP_URL com o endereço https do sistema para aceitar pagamentos.");
}

/** Cria a assinatura no Mercado Pago e devolve o link de pagamento. */
export async function startCheckout(params: { organizationId: string; plan: PayablePlan; cycle: Cycle; payerEmail: string }) {
  const amount = priceOf(params.plan, params.cycle);
  // Só em desenvolvimento: com um vendedor de teste, o Mercado Pago exige um comprador de teste.
  const testPayer = process.env.NODE_ENV !== "production" ? process.env.MERCADOPAGO_TEST_PAYER_EMAIL?.trim() : undefined;
  const payerEmail = testPayer || params.payerEmail;
  const backUrl = await paymentReturnUrl();
  const sub = await db.subscription.create({
    data: {
      organizationId: params.organizationId,
      plan: params.plan,
      cycle: params.cycle,
      amountCents: Math.round(amount * 100),
      payerEmail,
    },
  });
  try {
    const preapproval = await createPreapproval({
      reason: `Docvia ${PLANS[params.plan].label} (${CYCLE_LABELS[params.cycle].toLowerCase()})`,
      externalReference: sub.id,
      payerEmail,
      amount,
      cycle: params.cycle,
      backUrl,
    });
    if (!preapproval.init_point) throw new Error("O Mercado Pago não devolveu o link de pagamento.");
    await db.subscription.update({ where: { id: sub.id }, data: { mpPreapprovalId: preapproval.id, checkoutUrl: preapproval.init_point } });
    return preapproval.init_point;
  } catch (e) {
    await db.subscription.delete({ where: { id: sub.id } }).catch(() => {});
    throw e;
  }
}

/** Relê a assinatura no Mercado Pago e atualiza o sistema (é seguro chamar várias vezes). */
export async function syncSubscription(mpPreapprovalId: string) {
  const sub = await db.subscription.findUnique({ where: { mpPreapprovalId } });
  if (!sub) return null;
  const mp = await getPreapproval(mpPreapprovalId);
  const status = mapStatus(mp.status);
  const updated = await db.subscription.update({
    where: { id: sub.id },
    data: {
      status,
      nextPaymentAt: mp.next_payment_date ? new Date(mp.next_payment_date) : null,
      lastPaymentAt: mp.summarized?.last_charged_date ? new Date(mp.summarized.last_charged_date) : sub.lastPaymentAt,
    },
  });
  if (status === "ATIVA") await activate(updated);
  return updated;
}

/** Aviso de cobrança (mensal/anual): guarda o resultado e relê a assinatura. */
export async function syncAuthorizedPayment(authorizedPaymentId: string) {
  const payment = await getAuthorizedPayment(authorizedPaymentId);
  if (!payment.preapproval_id) return null;
  const sub = await db.subscription.findUnique({ where: { mpPreapprovalId: payment.preapproval_id } });
  if (!sub) return null;
  await db.subscription.update({
    where: { id: sub.id },
    data: { lastPaymentStatus: payment.payment?.status ?? payment.status ?? null },
  });
  return syncSubscription(payment.preapproval_id);
}

/** Assinatura confirmada: libera o plano e encerra assinaturas anteriores (troca de plano ou de ciclo). */
async function activate(sub: { id: string; organizationId: string; plan: string }) {
  await db.organization.update({ where: { id: sub.organizationId }, data: { plan: sub.plan } });
  const others = await db.subscription.findMany({
    where: { organizationId: sub.organizationId, id: { not: sub.id }, status: { in: ["ATIVA", "PAUSADA"] } },
  });
  for (const old of others) {
    try {
      if (old.mpPreapprovalId) await cancelPreapproval(old.mpPreapprovalId);
      await db.subscription.update({ where: { id: old.id }, data: { status: "CANCELADA", nextPaymentAt: null } });
    } catch (e) {
      // Fica "ativa" e a próxima sincronização tenta de novo: melhor do que cobrar duas vezes sem saber.
      console.error("[billing] não consegui cancelar a assinatura anterior", old.id, e);
    }
  }
}

export async function cancelSubscription(organizationId: string) {
  const sub = await db.subscription.findFirst({ where: { organizationId, status: { in: ["ATIVA", "PAUSADA"] } }, orderBy: { createdAt: "desc" } });
  if (!sub) throw new Error("Não há assinatura ativa para cancelar.");
  if (sub.mpPreapprovalId) await cancelPreapproval(sub.mpPreapprovalId);
  await db.subscription.update({ where: { id: sub.id }, data: { status: "CANCELADA", nextPaymentAt: null } });
}

export type BillingState = {
  mode: "MANUAL" | "ASSINATURA";
  /** Organização que paga pelo sistema e não tem assinatura ativa: o acesso fica bloqueado. */
  locked: boolean;
  reason: "PENDENTE" | "CANCELADA" | null;
  subscription: { id: string; plan: string; cycle: string; status: string; amountCents: number; nextPaymentAt: Date | null; lastPaymentStatus: string | null } | null;
  /** Assinatura nova (troca de plano) esperando o pagamento. */
  pendingChange: { plan: string; cycle: string; checkoutUrl: string | null } | null;
};

export const getBillingState = cache(async (organizationId: string): Promise<BillingState> => {
  const org = await db.organization.findUnique({
    where: { id: organizationId },
    select: {
      billingMode: true,
      subscriptions: {
        orderBy: { createdAt: "desc" },
        select: { id: true, plan: true, cycle: true, status: true, amountCents: true, nextPaymentAt: true, lastPaymentStatus: true, checkoutUrl: true },
      },
    },
  });
  if (!org || org.billingMode !== "ASSINATURA") return { mode: "MANUAL", locked: false, reason: null, subscription: null, pendingChange: null };
  const current = org.subscriptions.find((s) => s.status === "ATIVA") ?? org.subscriptions.find((s) => s.status === "PAUSADA") ?? null;
  const pending = org.subscriptions.find((s) => s.status === "PENDENTE") ?? null;
  if (current) {
    return { mode: "ASSINATURA", locked: false, reason: null, subscription: current, pendingChange: pending };
  }
  const latest = org.subscriptions[0] ?? null;
  return {
    mode: "ASSINATURA",
    locked: true,
    reason: latest?.status === "CANCELADA" ? "CANCELADA" : "PENDENTE",
    subscription: latest,
    pendingChange: pending,
  };
});
