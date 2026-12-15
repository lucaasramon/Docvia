import Link from "next/link";
import { Sparkles } from "lucide-react";

/** Aviso "este recurso não está no seu plano" (as ações também são bloqueadas no servidor). */
export function PlanNotice({ children, canSeePlan }: { children: React.ReactNode; canSeePlan?: boolean }) {
  return (
    <div className="flex items-start gap-3 rounded-lg bg-brand-50 px-4 py-3 text-sm text-brand-900 ring-1 ring-brand-100">
      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
      <p>
        {children}
        {canSeePlan && (
          <>
            {" "}
            <Link href="/admin/plan" className="font-medium underline">
              Ver meu plano
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
