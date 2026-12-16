import type { Metadata } from "next";
import { Download, MailWarning, PenLine } from "lucide-react";
import { db } from "@/lib/db";
import { getDocumentContext } from "@/lib/queries";
import { isMailConfigured } from "@/lib/mail";
import { SIGNATURE_REQUEST_STATUS, SIGNER_ROLES, SIGNER_STATUS, signingUrl, type SignerRole } from "@/lib/signatures";
import { cn, formatDateTime, versionLabel } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { DocumentTabs } from "@/components/document/document-tabs";
import { getPlanFlags } from "@/lib/plan";
import { PlanNotice } from "@/components/plan-notice";
import { SignatureRequestDialog } from "@/components/signature/signature-request-dialog";
import { CancelRequestButton, SignerActions } from "@/components/signature/signer-actions";

export const metadata: Metadata = { title: "Assinaturas do documento" };

export default async function DocumentSignaturesPage({ params }: PageProps<"/documents/[documentId]/signatures">) {
  const { documentId } = await params;
  const { document: doc, access, user } = await getDocumentContext(documentId);
  const latest = doc.versions[0];
  const [requests, users] = await Promise.all([
    db.signatureRequest.findMany({
      where: { documentId },
      orderBy: { createdAt: "desc" },
      include: {
        version: { select: { id: true, major: true, minor: true } },
        createdBy: { select: { id: true, name: true } },
        signers: { orderBy: [{ stage: "asc" }, { name: "asc" }] },
      },
    }),
    access.canEdit ? db.user.findMany({ where: { active: true, organizationId: user.organizationId }, select: { id: true, name: true, email: true, department: true }, orderBy: { name: "asc" } }) : [],
  ]);
  const flags = await getPlanFlags(user.organizationId);
  const canSend = flags.signatures && access.canEdit && doc.project.status === "ATIVO" && doc.status !== "OBSOLETO";

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Projetos", href: "/projects" },
          { label: doc.project.name, href: `/projects/${doc.project.id}` },
          { label: doc.code, href: `/documents/${doc.id}` },
          { label: "Assinaturas" },
        ]}
        title={doc.title}
        badge={
          <>
            <span className="rounded bg-brand-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-brand-700 ring-1 ring-brand-200">{versionLabel(latest)}</span>
            <StatusBadge status={doc.status} />
          </>
        }
        actions={canSend && <SignatureRequestDialog documentId={doc.id} versionLabel={versionLabel(latest)} users={users} currentUserId={user.id} />}
      />
      <DocumentTabs documentId={doc.id} active="signatures" />

      {!flags.signatures && (
        <div className="mb-4">
          <PlanNotice canSeePlan={user.role === "ADMIN"}>A assinatura por e-mail não faz parte do plano {flags.label}.</PlanNotice>
        </div>
      )}

      {!isMailConfigured() && access.canEdit && (
        <div className="mb-4 flex items-start gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <MailWarning className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            O envio de e-mail ainda não está configurado neste servidor (Resend). Os pedidos funcionam normalmente, mas os e-mails não saem: use <strong>Copiar link</strong> ao lado de cada pessoa e envie você mesmo.
          </span>
        </div>
      )}

      {requests.length === 0 ? (
        <Card>
          <EmptyState
            icon={<PenLine className="h-5 w-5" />}
            title="Nenhum pedido de assinatura"
            description={canSend ? "Clique em “Enviar para assinatura” para escolher quem aprova e quem assina, e em que ordem." : "Quando alguém enviar este documento para assinatura, o andamento aparece aqui."}
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {await Promise.all(
            requests.map(async (r) => {
              const status = SIGNATURE_REQUEST_STATUS[r.status as keyof typeof SIGNATURE_REQUEST_STATUS];
              const signed = r.signers.filter((s) => s.status === "ASSINADO").length;
              const stages = [...new Set(r.signers.map((s) => s.stage))];
              const canManage = r.createdBy.id === user.id || access.canManage;
              const urls = access.canEdit ? Object.fromEntries(await Promise.all(r.signers.map(async (s) => [s.id, await signingUrl(s.token)] as const))) : {};
              return (
                <Card key={r.id} className="overflow-hidden">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium ring-1", status.className)}>{status.label}</span>
                        <span className="font-mono text-xs font-semibold text-brand-700">{versionLabel(r.version)}</span>
                        {r.version.id !== latest.id && <span className="text-xs text-slate-500">(o documento já tem versão mais nova)</span>}
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        Enviado por <strong>{r.createdBy.name}</strong> em {formatDateTime(r.createdAt)}
                        {r.completedAt && ` · ${r.status === "CONCLUIDA" ? "concluído" : "encerrado"} em ${formatDateTime(r.completedAt)}`}
                      </p>
                      {r.message && <p className="mt-1 text-sm text-slate-500 italic">“{r.message}”</p>}
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="text-sm font-semibold text-slate-900">{signed} de {r.signers.length}</p>
                        <div className="mt-1 h-1.5 w-32 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${(signed / r.signers.length) * 100}%` }} />
                        </div>
                      </div>
                      <a href={`/api/signatures/${r.id}/pdf`} className={buttonClass("secondary", "sm")} title="PDF com a página de assinaturas">
                        <Download className="h-3.5 w-3.5" /> PDF
                      </a>
                      {canManage && r.status === "EM_ANDAMENTO" && <CancelRequestButton requestId={r.id} />}
                    </div>
                  </div>

                  <ol className="divide-y divide-slate-100">
                    {stages.map((stage) => {
                      const people = r.signers.filter((s) => s.stage === stage);
                      const role = people[0].role as SignerRole;
                      const done = people.every((p) => p.status === "ASSINADO");
                      const current = r.status === "EM_ANDAMENTO" && stage === r.currentStage;
                      return (
                        <li key={stage} className={cn("px-5 py-3", current && "bg-sky-50/40")}>
                          <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                            <span className={cn("flex h-5 w-5 items-center justify-center rounded-full text-[11px] text-white", done ? "bg-emerald-600" : current ? "bg-sky-600" : "bg-slate-300")}>{stage}</span>
                            Etapa {stage} · {SIGNER_ROLES[role].label}
                            {current && <span className="font-medium text-sky-700 normal-case">· em andamento</span>}
                          </p>
                          <ul className="space-y-2">
                            {people.map((s) => {
                              const st = SIGNER_STATUS[s.status as keyof typeof SIGNER_STATUS];
                              return (
                                <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200">
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium text-slate-900">
                                      {s.name} {!s.userId && <span className="text-xs font-normal text-slate-400">(externo)</span>}
                                    </p>
                                    <p className="truncate text-xs text-slate-500">{s.email}</p>
                                  </div>
                                  <div className="text-right text-xs text-slate-500">
                                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium ring-1", st.className)}>{st.label}</span>
                                    <p className="mt-0.5">
                                      {s.signedAt
                                        ? `${s.status === "RECUSADO" ? "Recusou" : SIGNER_ROLES[role].done} em ${formatDateTime(s.signedAt)}`
                                        : s.viewedAt
                                          ? `Abriu em ${formatDateTime(s.viewedAt)}`
                                          : s.sentAt
                                            ? `Enviado em ${formatDateTime(s.sentAt)}`
                                            : ""}
                                    </p>
                                  </div>
                                  {s.declineReason && <p className="w-full text-xs text-rose-700">Motivo: “{s.declineReason}”</p>}
                                  {s.status === "PENDENTE" && access.canEdit && <SignerActions signerId={s.id} url={urls[s.id]} canResend={canManage} />}
                                </li>
                              );
                            })}
                          </ul>
                        </li>
                      );
                    })}
                  </ol>
                </Card>
              );
            }),
          )}
        </div>
      )}
    </>
  );
}
