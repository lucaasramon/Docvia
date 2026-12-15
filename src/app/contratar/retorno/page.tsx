import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { syncSubscription } from "@/lib/billing";
import { PLANS, isPlanKey } from "@/lib/plans";
import { Logo } from "@/components/logo";
import { AutoRefresh } from "@/components/auto-refresh";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Confirmando pagamento" };

/** Para onde o Mercado Pago devolve a pessoa depois do pagamento. Confere o estado direto na API (não depende do webhook). */
export default async function ReturnPage({ searchParams }: PageProps<"/contratar/retorno">) {
  const session = await getSessionUser();
  if (!session) redirect("/login?next=/contratar/retorno");
  const sp = (await searchParams) as { preapproval_id?: string };

  const subs = await db.subscription.findMany({ where: { organizationId: session.user.organizationId }, orderBy: { createdAt: "desc" } });
  const target = (sp.preapproval_id && subs.find((s) => s.mpPreapprovalId === sp.preapproval_id)) || subs.find((s) => s.status === "PENDENTE") || subs[0];
  let status = target?.status ?? "PENDENTE";
  if (target?.mpPreapprovalId) {
    try {
      status = (await syncSubscription(target.mpPreapprovalId))?.status ?? status;
    } catch (e) {
      console.error("[retorno] não consegui consultar o Mercado Pago", e);
    }
  }
  const planLabel = target && isPlanKey(target.plan) ? PLANS[target.plan].label : "";

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 p-6 text-center">
      <Logo />
      {status === "ATIVA" ? (
        <>
          <CheckCircle2 className="mt-6 h-12 w-12 text-emerald-600" />
          <h1 className="text-2xl font-bold text-slate-900">Pagamento confirmado!</h1>
          <p className="max-w-md text-slate-600">Sua assinatura do plano {planLabel} está ativa. Já pode usar a Docvia.</p>
          <Link href="/" className={buttonClass("primary", "lg")}>
            Entrar no sistema
          </Link>
        </>
      ) : status === "CANCELADA" ? (
        <>
          <XCircle className="mt-6 h-12 w-12 text-rose-600" />
          <h1 className="text-2xl font-bold text-slate-900">A assinatura não foi concluída</h1>
          <p className="max-w-md text-slate-600">O pagamento foi cancelado ou recusado. Você pode tentar de novo.</p>
          <Link href="/assinatura-pendente" className={buttonClass("primary", "lg")}>
            Tentar de novo
          </Link>
        </>
      ) : (
        <>
          <AutoRefresh seconds={5} />
          <Clock className="mt-6 h-12 w-12 text-amber-500" />
          <h1 className="text-2xl font-bold text-slate-900">Aguardando a confirmação do pagamento</h1>
          <p className="max-w-md text-slate-600">Isso costuma levar alguns segundos. Esta página atualiza sozinha. Se você ainda não concluiu o pagamento, volte ao Mercado Pago.</p>
          <Link href="/assinatura-pendente" className={buttonClass("secondary")}>
            Voltar ao pagamento
          </Link>
        </>
      )}
    </main>
  );
}
