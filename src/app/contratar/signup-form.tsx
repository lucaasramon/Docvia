"use client";

import { useActionState, useState } from "react";
import { Lock } from "lucide-react";
import { signUpAndCheckout } from "@/app/actions/billing";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/form";
import { PLANS } from "@/lib/plans";
import { cn } from "@/lib/utils";

type PayablePlan = "ESSENCIAL" | "PROFISSIONAL";
type Cycle = "MENSAL" | "ANUAL";

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export function SignUpForm({ initialPlan, initialCycle }: { initialPlan: PayablePlan; initialCycle: Cycle }) {
  const [state, action, pending] = useActionState(signUpAndCheckout, null);
  const [plan, setPlan] = useState<PayablePlan>(initialPlan);
  const [cycle, setCycle] = useState<Cycle>(initialCycle);
  const price = PLANS[plan].price!;
  const total = cycle === "ANUAL" ? price.yearly : price.monthly;

  return (
    <form action={action} className="mt-8 grid gap-8 lg:grid-cols-[1fr_340px]">
      <input type="hidden" name="plan" value={plan} />
      <input type="hidden" name="cycle" value={cycle} />

      <div className="space-y-6">
        <section className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <h2 className="font-semibold text-slate-900">1. Escolha o plano</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(["ESSENCIAL", "PROFISSIONAL"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setPlan(k)}
                aria-pressed={plan === k}
                className={cn("rounded-lg p-4 text-left ring-1 transition", plan === k ? "bg-brand-50 ring-2 ring-brand-600" : "bg-white ring-slate-300 hover:ring-brand-300")}
              >
                <p className="font-semibold text-slate-900">{PLANS[k].label}</p>
                <p className="mt-1 text-sm text-slate-600">
                  {brl(PLANS[k].price!.monthly)}
                  <span className="text-slate-400"> /mês</span>
                </p>
              </button>
            ))}
          </div>
          <div role="group" aria-label="Período de cobrança" className="mt-4 inline-flex rounded-lg bg-slate-100 p-1 text-sm font-medium">
            {(["MENSAL", "ANUAL"] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCycle(c)}
                aria-pressed={cycle === c}
                className={cn("rounded-md px-4 py-1.5 transition", cycle === c ? "bg-white text-brand-700 shadow-sm" : "text-slate-600")}
              >
                {c === "MENSAL" ? "Mensal" : "Anual (2 meses grátis)"}
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-4 rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <h2 className="font-semibold text-slate-900">2. Dados da conta</h2>
          <Field label="Nome da empresa" htmlFor="company">
            <Input id="company" name="company" required defaultValue={state?.values.company} autoComplete="organization" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Seu nome completo" htmlFor="name">
              <Input id="name" name="name" required defaultValue={state?.values.name} autoComplete="name" />
            </Field>
            <Field label="E-mail (será o administrador)" htmlFor="email">
              <Input id="email" name="email" type="email" required defaultValue={state?.values.email} autoComplete="email" />
            </Field>
          </div>
          <Field label="Senha" htmlFor="password" hint="Mínimo de 8 caracteres.">
            <Input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" />
          </Field>
        </section>
      </div>

      <aside className="h-fit rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200 lg:sticky lg:top-6">
        <h2 className="font-semibold text-slate-900">Resumo</h2>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-slate-500">Plano</dt>
            <dd className="font-medium text-slate-900">{PLANS[plan].label}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Cobrança</dt>
            <dd className="font-medium text-slate-900">{cycle === "ANUAL" ? "Anual" : "Mensal"}</dd>
          </div>
          <div className="flex justify-between border-t border-slate-100 pt-3 text-base">
            <dt className="font-semibold text-slate-900">Total</dt>
            <dd className="font-bold text-slate-900">
              {brl(total)}
              <span className="text-xs font-normal text-slate-500"> /{cycle === "ANUAL" ? "ano" : "mês"}</span>
            </dd>
          </div>
        </dl>
        <label className="mt-4 flex cursor-pointer gap-2 text-sm text-slate-600">
          <input type="checkbox" name="terms" required defaultChecked={!!state} className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600" />
          <span>
            Li e aceito os{" "}
            <a href="/termos" target="_blank" className="text-brand-600 underline">
              Termos de Uso
            </a>{" "}
            e a{" "}
            <a href="/privacidade" target="_blank" className="text-brand-600 underline">
              Política de Privacidade
            </a>
            .
          </span>
        </label>
        <div className="mt-4">
          <FormError message={state?.error} />
        </div>
        <Button type="submit" size="lg" className="mt-4 w-full justify-center" disabled={pending}>
          {pending ? "Preparando o pagamento..." : "Ir para o pagamento"}
        </Button>
        <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-500">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Você informa o cartão no ambiente do Mercado Pago. A Docvia não guarda os dados do cartão. A renovação é automática e você cancela quando quiser.
        </p>
      </aside>
    </form>
  );
}
