"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { cancelMySubscription, goToCheckout } from "@/app/actions/billing";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { PLANS } from "@/lib/plans";

export function BillingActions({ plan, cycle, canCancel }: { plan: string; cycle: string; canCancel: boolean }) {
  const [newPlan, setNewPlan] = useState(plan === "ESSENCIAL" ? "ESSENCIAL" : "PROFISSIONAL");
  const [newCycle, setNewCycle] = useState(cycle === "ANUAL" ? "ANUAL" : "MENSAL");
  const [pending, start] = useTransition();
  const same = newPlan === plan && newCycle === cycle;

  return (
    <div className="space-y-4 border-t border-slate-100 p-5">
      <div>
        <p className="text-sm font-medium text-slate-800">Mudar de plano ou de período</p>
        <p className="mt-0.5 text-xs text-slate-500">Você paga a nova assinatura no Mercado Pago e a anterior é encerrada quando o novo pagamento for confirmado.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Select aria-label="Plano" value={newPlan} onChange={(e) => setNewPlan(e.target.value)} className="w-40">
            <option value="ESSENCIAL">{PLANS.ESSENCIAL.label}</option>
            <option value="PROFISSIONAL">{PLANS.PROFISSIONAL.label}</option>
          </Select>
          <Select aria-label="Período" value={newCycle} onChange={(e) => setNewCycle(e.target.value)} className="w-32">
            <option value="MENSAL">Mensal</option>
            <option value="ANUAL">Anual</option>
          </Select>
          <Button
            variant="secondary"
            disabled={pending || same}
            onClick={() =>
              start(async () => {
                const r = await goToCheckout(newPlan, newCycle);
                if (r && !r.ok) toast.error(r.error);
              })
            }
          >
            Continuar para o pagamento
          </Button>
        </div>
      </div>
      {canCancel && (
        <div>
          <Button
            variant="danger"
            size="sm"
            disabled={pending}
            onClick={() => {
              if (!window.confirm("Cancelar a assinatura? O acesso da sua empresa será bloqueado imediatamente, e os dados continuam guardados.")) return;
              start(async () => {
                const r = await cancelMySubscription();
                if (r.ok) toast.success(r.message);
                else toast.error(r.error);
              });
            }}
          >
            Cancelar assinatura
          </Button>
        </div>
      )}
    </div>
  );
}
