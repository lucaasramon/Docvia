import type { Metadata } from "next";
import { Check, Minus } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { getOrgPlan, getOrgUsage } from "@/lib/plan";
import { CYCLE_LABELS, SUBSCRIPTION_STATUS, getBillingState } from "@/lib/billing";
import { BillingActions } from "./billing-actions";
import { FEATURE_LABELS, PLANS, formatBytes, isPlanKey, type PlanFeature } from "@/lib/plans";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { cn, formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Meu plano" };

function Meter({ label, used, limit, format = String }: { label: string; used: number; limit: number | null; format?: (n: number) => string }) {
  const pct = limit === null ? 0 : limit === 0 ? 100 : Math.min(100, Math.round((used / limit) * 100));
  const tone = pct >= 100 ? "bg-rose-500" : pct >= 80 ? "bg-amber-500" : "bg-brand-600";
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium text-slate-800">{label}</span>
        <span className="text-slate-500">
          {format(used)} {limit === null ? "· sem limite" : `de ${format(limit)}`}
        </span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={limit === null ? undefined : pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        {limit !== null && <div className={cn("h-full rounded-full", tone)} style={{ width: `${pct}%` }} />}
      </div>
      {limit !== null && pct >= 80 && (
        <p className={cn("mt-1.5 text-xs", pct >= 100 ? "text-rose-600" : "text-amber-700")}>
          {pct >= 100 ? "Limite atingido: novas criações ficam bloqueadas." : "Perto do limite do plano."}
        </p>
      )}
    </div>
  );
}

export default async function PlanPage() {
  const admin = await requireAdmin();
  const [planKey, usage, org, billing] = await Promise.all([
    getOrgPlan(admin.organizationId),
    getOrgUsage(admin.organizationId),
    db.organization.findUnique({ where: { id: admin.organizationId }, select: { name: true } }),
    getBillingState(admin.organizationId),
  ]);
  const sub = billing.subscription;
  const subStatus = sub ? SUBSCRIPTION_STATUS[sub.status as keyof typeof SUBSCRIPTION_STATUS] : null;
  const plan = PLANS[planKey];
  const features = Object.keys(plan.features) as PlanFeature[];

  return (
    <>
      <PageHeader title="Meu plano" description={`${org?.name ?? "Organização"} · plano ${plan.label}`} />
      {billing.mode === "ASSINATURA" && sub && subStatus && (
        <Card className="mb-6">
          <CardHeader title="Assinatura" description="Cobrança recorrente pelo Mercado Pago." />
          <dl className="grid gap-4 p-5 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-slate-500">Situação</dt>
              <dd className="mt-1">
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium ring-1", subStatus.className)}>{subStatus.label}</span>
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Plano</dt>
              <dd className="mt-1 font-medium text-slate-900">
                {isPlanKey(sub.plan) ? PLANS[sub.plan].label : sub.plan} · {CYCLE_LABELS[sub.cycle as keyof typeof CYCLE_LABELS] ?? sub.cycle}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Valor</dt>
              <dd className="mt-1 font-medium text-slate-900">{(sub.amountCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Próxima cobrança</dt>
              <dd className="mt-1 font-medium text-slate-900">{sub.nextPaymentAt ? formatDate(sub.nextPaymentAt) : "—"}</dd>
            </div>
          </dl>
          {sub.status === "PAUSADA" && (
            <p className="mx-5 mb-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-200">
              A última cobrança não foi aprovada. Atualize o cartão no Mercado Pago para a assinatura continuar ativa.
            </p>
          )}
          {billing.pendingChange && (
            <p className="mx-5 mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
              Há uma mudança de plano aguardando pagamento.{" "}
              {billing.pendingChange.checkoutUrl && (
                <a className="font-medium underline" href={billing.pendingChange.checkoutUrl}>
                  Concluir pagamento
                </a>
              )}
            </p>
          )}
          <BillingActions plan={sub.plan} cycle={sub.cycle} canCancel />
        </Card>
      )}
      {billing.mode === "MANUAL" && (
        <p className="mb-6 rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-600">Este plano foi contratado diretamente com a Docvia, sem cobrança pelo sistema.</p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader title="Uso do plano" description="O que a sua organização já consome do que o plano inclui." />
          <div className="space-y-6 p-5">
            <Meter label="Usuários ativos" used={usage.users} limit={plan.limits.users} />
            <Meter label="Projetos ativos" used={usage.projects} limit={plan.limits.projects} />
            <Meter label="Armazenamento" used={usage.storageBytes} limit={plan.limits.storageBytes} format={formatBytes} />
            {plan.features.signatures && <Meter label="Pedidos de assinatura neste mês" used={usage.signaturesThisMonth} limit={plan.limits.signaturesPerMonth} />}
          </div>
        </Card>

        <Card>
          <CardHeader title="Recursos do plano" />
          <ul className="space-y-3 p-5 text-sm">
            {features.map((f) => (
              <li key={f} className={cn("flex items-start gap-2.5", plan.features[f] ? "text-slate-700" : "text-slate-400")}>
                {plan.features[f] ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <Minus className="mt-0.5 h-4 w-4 shrink-0" />}
                <span className="first-letter:uppercase">{FEATURE_LABELS[f].name.replace(/^(o|a|os|as) /, "")}</span>
              </li>
            ))}
          </ul>
          {planKey !== "EMPRESARIAL" && (
            <p className="border-t border-slate-100 p-5 text-sm text-slate-600">
              Precisa de mais? Fale com a Docvia em{" "}
              <a className="font-medium text-brand-700 underline" href="mailto:contato@docvia.com?subject=Mudan%C3%A7a%20de%20plano">
                contato@docvia.com
              </a>{" "}
              para mudar de plano.
            </p>
          )}
        </Card>
      </div>
    </>
  );
}
