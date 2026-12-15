import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="font-mono text-sm text-brand-600">404</p>
      <h1 className="text-xl font-semibold">Página não encontrada</h1>
      <p className="text-sm text-slate-500">O projeto ou documento pode ter sido removido ou você digitou um endereço incorreto.</p>
      <Link href="/" className={buttonClass("primary", "md", "mt-2")}>Voltar ao início</Link>
    </main>
  );
}
