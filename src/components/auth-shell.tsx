import Link from "next/link";
import { Logo } from "@/components/logo";

/** Tela estreita das etapas de acesso (recuperar e redefinir senha). */
export function AuthShell({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <Logo className="mb-8" />
        <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
        <p className="mt-1 mb-6 text-sm text-slate-500">{description}</p>
        {children}
        <p className="mt-6 text-sm">
          <Link href="/login" className="text-brand-600 hover:underline">
            Voltar para o login
          </Link>
        </p>
      </div>
    </main>
  );
}
