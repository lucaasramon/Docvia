"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { goToCheckout } from "@/app/actions/billing";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { PLANS } from "@/lib/plans";

export function PendingCheckout({ initialPlan, initialCycle }: { initialPlan: "ESSENCIAL" | "PROFISSIONAL"; initialCycle: "MENSAL" | "ANUAL" }) {
  const [plan, setPlan] = useState(initialPlan);
  const [cycle, setCycle] = useState(initialCycle);
  const [payerEmail, setPayerEmail] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex gap-2">
        <Select aria-label="Plano" value={plan} onChange={(e) => setPlan(e.target.value as typeof plan)} className="w-40">
          <option value="ESSENCIAL">{PLANS.ESSENCIAL.label}</option>
          <option value="PROFISSIONAL">{PLANS.PROFISSIONAL.label}</option>
        </Select>
        <Select aria-label="Período" value={cycle} onChange={(e) => setCycle(e.target.value as typeof cycle)} className="w-32">
          <option value="MENSAL">Mensal</option>
          <option value="ANUAL">Anual</option>
        </Select>
      </div>
      <Input
        type="email"
        aria-label="E-mail da conta do Mercado Pago"
        placeholder="E-mail da conta do Mercado Pago (se for outro)"
        value={payerEmail}
        onChange={(e) => setPayerEmail(e.target.value)}
        className="w-80"
      />
      <Button
        size="lg"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await goToCheckout(plan, cycle, payerEmail);
            if (r && !r.ok) toast.error(r.error);
          })
        }
      >
        {pending ? "Abrindo o pagamento..." : "Ir para o pagamento"}
      </Button>
    </div>
  );
}
