import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LockKeyhole } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { getBillingState } from "@/lib/billing";
import { logout } from "@/app/actions/auth";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { PendingCheckout } from "./pending-checkout";

export const metadata: Metadata = { title: "Assinatura pendente" };

export default async function PendingSubscriptionPage({ searchParams }: PageProps<"/assinatura-pendente">) {
  const session = await getSessionUser();
  if (!session) redirect("/api/auth/expired");
  if (!session.locked) redirect("/");
  const { erro } = (await searchParams) as { erro?: string };
  const billing = await getBillingState(session.user.organizationId);
  const canceled = billing.reason === "CANCELADA";
  const isAdmin = session.user.role === "ADMIN";

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 p-6 text-center">
      <Logo />
      <LockKeyhole className="mt-6 h-10 w-10 text-slate-400" />
      <h1 className="text-2xl font-bold text-slate-900">{canceled ? "Assinatura cancelada" : "Falta concluir o pagamento"}</h1>
      <p className="max-w-md text-slate-600">
        {canceled
          ? "O acesso da sua empresa fica bloqueado enquanto não houver uma assinatura ativa. Seus dados continuam guardados."
          : "A assinatura da sua empresa ainda não foi paga. Conclua o pagamento para liberar o acesso."}
      </p>
      {erro && <p className="max-w-md rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-200">{erro}</p>}
      {isAdmin ? (
        <PendingCheckout initialPlan={billing.subscription?.plan === "ESSENCIAL" ? "ESSENCIAL" : "PROFISSIONAL"} initialCycle={billing.subscription?.cycle === "ANUAL" ? "ANUAL" : "MENSAL"} />
      ) : (
        <p className="max-w-md text-sm text-slate-500">Peça a um administrador da sua empresa para concluir o pagamento.</p>
      )}
      {billing.pendingChange && (
        <Link href="/contratar/retorno" className="text-sm font-medium text-brand-700 underline">
          Já paguei: conferir pagamento
        </Link>
      )}
      <form action={logout}>
        <Button type="submit" variant="ghost" size="sm">
          Sair
        </Button>
      </form>
    </main>
  );
}
