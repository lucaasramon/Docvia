import Link from "next/link";
import { cn } from "@/lib/utils";

export function LegalLinks({ className }: { className?: string }) {
  return (
    <p className={cn("flex flex-wrap gap-4 text-xs text-slate-500", className)}>
      <Link href="/termos" className="hover:text-brand-600">
        Termos de Uso
      </Link>
      <Link href="/privacidade" className="hover:text-brand-600">
        Política de Privacidade
      </Link>
    </p>
  );
}
