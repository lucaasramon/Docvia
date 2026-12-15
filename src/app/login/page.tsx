import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-brand-800 p-12 text-white lg:flex">
        <Logo dark />
        <div>
          <h1 className="text-3xl font-semibold leading-tight">
            A documentação dos projetos do Sistema FIEP, em um só lugar.
          </h1>
          <ul className="mt-6 space-y-2 text-brand-100">
            <li>• Versionamento automático de cada alteração</li>
            <li>• Edição colaborativa direto no navegador</li>
            <li>• Fluxo de revisão e aprovação com trilha de auditoria</li>
          </ul>
        </div>
        <p className="text-xs text-brand-200">Uso interno · Sistema FIEP</p>
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <Logo className="mb-8 lg:hidden" />
          <h2 className="text-xl font-semibold text-slate-900">Entrar</h2>
          <p className="mt-1 mb-6 text-sm text-slate-500">Use seu e-mail corporativo para acessar.</p>
          <LoginForm next={typeof next === "string" ? next : undefined} />
        </div>
      </section>
    </main>
  );
}
