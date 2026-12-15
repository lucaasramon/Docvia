import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { SignUpForm } from "./signup-form";

export const metadata: Metadata = { title: "Assinar a Docvia" };

export default async function ContratarPage({ searchParams }: PageProps<"/contratar">) {
  const sp = (await searchParams) as { plano?: string; ciclo?: string };
  const plan = sp.plano === "ESSENCIAL" ? "ESSENCIAL" : "PROFISSIONAL";
  const cycle = sp.ciclo === "ANUAL" ? "ANUAL" : "MENSAL";
  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
          <Link href="/" aria-label="Docvia, página inicial">
            <Logo />
          </Link>
          <Link href="/login" className="text-sm font-medium text-slate-600 hover:text-brand-600">
            Já tenho conta
          </Link>
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-5 py-10">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Assine a Docvia</h1>
        <p className="mt-2 text-slate-600">Crie a conta da sua empresa e siga para o pagamento seguro no Mercado Pago. Você pode cancelar quando quiser.</p>
        <SignUpForm initialPlan={plan} initialCycle={cycle} />
      </div>
    </main>
  );
}
