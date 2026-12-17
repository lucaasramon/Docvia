import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { LegalLinks } from "@/components/legal-links";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, senha } = await searchParams;
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-brand-800 p-12 text-white lg:flex">
        <Logo dark />
        <div>
          <h1 className="text-3xl font-semibold leading-tight">
            A documentação dos seus projetos, em um só lugar.
          </h1>
          <ul className="mt-6 space-y-2 text-brand-100">
            <li>• Versionamento automático de cada alteração</li>
            <li>• Edição colaborativa direto no navegador</li>
            <li>• Fluxo de revisão e aprovação com trilha de auditoria</li>
          </ul>
        </div>
        <p className="text-xs text-brand-200">Docvia · todo documento tem uma história</p>
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <Logo className="mb-8 lg:hidden" />
          <h2 className="text-xl font-semibold text-slate-900">Entrar</h2>
          <p className="mt-1 mb-6 text-sm text-slate-500">Use seu e-mail e senha para acessar.</p>
          {senha === "alterada" && (
            <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 ring-1 ring-emerald-200">
              Senha alterada. Entre com a nova senha.
            </p>
          )}
          <LoginForm next={typeof next === "string" ? next : undefined} />
          <LegalLinks className="mt-8 justify-center" />
        </div>
      </section>
    </main>
  );
}
