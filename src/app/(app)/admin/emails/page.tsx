import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Mail } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isMailConfigured } from "@/lib/mail";
import { cn, formatDateTime } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "E-mails enviados" };

const STATUS = {
  ENVIADO: { label: "Enviado", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  NAO_CONFIGURADO: { label: "Não saiu (SMTP não configurado)", className: "bg-amber-50 text-amber-800 ring-amber-200" },
  FALHOU: { label: "Falhou", className: "bg-rose-50 text-rose-700 ring-rose-200" },
} as const;

/** Últimos e-mails do sistema (administradores). Sem SMTP, é aqui que dá para ver o que seria enviado. */
export default async function EmailsPage() {
  const user = await requireUser();
  if (user.role !== "ADMIN") notFound();
  const emails = await db.emailLog.findMany({ where: { organizationId: user.organizationId }, orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <>
      <PageHeader
        title="E-mails enviados"
        description={isMailConfigured() ? "Os 100 e-mails mais recentes enviados pelo sistema." : "O SMTP não está configurado: os e-mails não saem, mas ficam registrados aqui (configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS e MAIL_FROM no .env)."}
      />
      {emails.length === 0 ? (
        <Card>
          <EmptyState icon={<Mail className="h-5 w-5" />} title="Nenhum e-mail ainda" description="Os pedidos de assinatura geram e-mails que aparecem aqui." />
        </Card>
      ) : (
        <Card>
          <ul className="divide-y divide-slate-100">
            {emails.map((e) => {
              const st = STATUS[e.status as keyof typeof STATUS] ?? STATUS.FALHOU;
              return (
                <li key={e.id}>
                  <details className="group px-5 py-3">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900">{e.subject}</span>
                        <span className="block truncate text-xs text-slate-500">Para {e.to} · {formatDateTime(e.createdAt)}</span>
                      </span>
                      <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium ring-1", st.className)}>{st.label}</span>
                    </summary>
                    {e.error && <p className="mt-2 text-xs text-rose-700">{e.error}</p>}
                    {/* O HTML foi montado pelo próprio sistema (emailLayout escapa o texto); fica isolado num iframe sem scripts. */}
                    <iframe srcDoc={e.html} sandbox="" title={e.subject} className="mt-3 h-[480px] w-full rounded-lg bg-white ring-1 ring-slate-200" />
                  </details>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}
