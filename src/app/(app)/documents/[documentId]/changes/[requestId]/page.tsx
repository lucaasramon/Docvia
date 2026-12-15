import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { diffWords } from "diff";
import { AlertTriangle, Download, FileText } from "lucide-react";
import { db } from "@/lib/db";
import { getDocumentContext } from "@/lib/queries";
import { CHANGE_STATUS, type ChangeStatus } from "@/lib/change-requests";
import { cn, formatBytes, formatDateTime, versionLabel } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";
import { ChangeReviewActions } from "@/components/document/change-review-actions";

export const metadata: Metadata = { title: "Alteração aguardando aprovação" };

export default async function ChangeRequestPage({ params }: PageProps<"/documents/[documentId]/changes/[requestId]">) {
  const { documentId, requestId } = await params;
  const { document: doc, access, user } = await getDocumentContext(documentId);
  const request = await db.changeRequest.findFirst({
    where: { id: requestId, documentId },
    include: {
      createdBy: { select: { id: true, name: true } },
      reviewedBy: { select: { name: true } },
      baseVersion: true,
    },
  });
  if (!request) notFound();

  const latest = doc.versions[0];
  const pending = request.status === "PENDENTE";
  const stale = pending && latest.id !== request.baseVersionId;
  const status = CHANGE_STATUS[request.status as ChangeStatus] ?? CHANGE_STATUS.PENDENTE;
  const resultVersion = request.versionId ? doc.versions.find((v) => v.id === request.versionId) : null;

  const isEditor = request.contentHtml !== null;
  const parts = isEditor ? diffWords(request.baseVersion.contentText ?? "", request.contentText ?? "") : [];
  const added = parts.filter((p) => p.added).reduce((n, p) => n + p.value.split(/\s+/).filter(Boolean).length, 0);
  const removed = parts.filter((p) => p.removed).reduce((n, p) => n + p.value.split(/\s+/).filter(Boolean).length, 0);

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Projetos", href: "/projects" },
          { label: doc.project.name, href: `/projects/${doc.project.id}` },
          { label: doc.code, href: `/documents/${doc.id}` },
          { label: "Alteração proposta" },
        ]}
        title={`Alteração proposta por ${request.createdBy.name}`}
        badge={<span className={cn("rounded-full px-2 py-0.5 text-xs font-medium ring-1", status.className)}>{status.label}</span>}
        description={`${doc.code} — ${doc.title}`}
        actions={
          pending && (
            <ChangeReviewActions
              requestId={request.id}
              documentId={doc.id}
              canReview={access.canManage}
              isAuthor={request.createdById === user.id}
              stale={stale}
              authorName={request.createdBy.name}
            />
          )
        }
      />

      {pending && access.canManage && !stale && (
        <p className="mb-4 rounded-lg bg-brand-50 px-4 py-3 text-sm text-brand-900 ring-1 ring-brand-200">
          Confira abaixo o que {request.createdBy.name} mudou. Ao <strong>aprovar</strong>, o documento passa para a próxima versão com essas mudanças; ao <strong>recusar</strong>, nada muda e a pessoa recebe o motivo.
        </p>
      )}
      {pending && !access.canManage && (
        <p className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          Esta alteração está aguardando a aprovação do responsável pelo projeto. O documento só muda de versão depois que ele aprovar.
        </p>
      )}
      {stale && (
        <div className="mb-4 flex items-start gap-2 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-900 ring-1 ring-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            O documento mudou depois desta proposta (ela foi feita sobre a {versionLabel(request.baseVersion)} e agora ele está na {versionLabel(latest)}).
            Aprovar apagaria as mudanças mais novas, por isso a aprovação está bloqueada.
            {access.canManage ? " Recuse e peça para a pessoa refazer a partir da versão atual." : " Abra o editor de novo para refazer a alteração sobre a versão atual."}
          </span>
        </div>
      )}
      {request.status !== "PENDENTE" && request.status !== "CANCELADA" && (
        <div
          className={cn(
            "mb-4 rounded-lg px-4 py-3 text-sm ring-1",
            request.status === "APROVADA" ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : "bg-rose-50 text-rose-900 ring-rose-200",
          )}
        >
          <p>
            {request.status === "APROVADA" ? "Aprovada" : "Recusada"} por <strong>{request.reviewedBy?.name ?? "—"}</strong>
            {request.reviewedAt && ` em ${formatDateTime(request.reviewedAt)}`}
            {resultVersion && (
              <>
                {" "}· virou a{" "}
                <Link href={`/documents/${doc.id}/versions/${resultVersion.id}`} className="font-medium underline">{versionLabel(resultVersion)}</Link>
              </>
            )}
          </p>
          {request.reviewNote && <p className="mt-1">“{request.reviewNote}”</p>}
        </div>
      )}
      {request.status === "CANCELADA" && (
        <p className="mb-4 rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700">
          Proposta cancelada{request.reviewNote ? `: ${request.reviewNote}` : " por quem enviou."}
        </p>
      )}

      <div className="mb-4 grid gap-4 sm:grid-cols-2">
        <Card className="p-4 text-sm">
          <p className="text-xs font-medium text-slate-500">O que mudou (nas palavras de quem editou)</p>
          <p className="mt-1 text-slate-900">{request.changeSummary}</p>
          <p className="mt-2 text-xs text-slate-500">
            {request.createdBy.name} · enviado em {formatDateTime(request.createdAt)} · {request.bump === "major" ? "mudança grande (versão principal)" : "ajuste (versão menor)"}
          </p>
        </Card>
        <Card className="p-4 text-sm">
          <p className="text-xs font-medium text-slate-500">Feita a partir de</p>
          <p className="mt-1 font-mono text-xs font-semibold text-brand-700">{versionLabel(request.baseVersion)}</p>
          <p className="mt-1 text-slate-800">{request.baseVersion.changeSummary}</p>
          {isEditor && (
            <p className="mt-2 text-sm">
              <span className="font-medium text-emerald-700">+{added} palavra(s)</span> ·{" "}
              <span className="font-medium text-rose-700">−{removed} palavra(s)</span>
            </p>
          )}
        </Card>
      </div>

      {isEditor ? (
        <>
          <Card className="mb-6 p-8">
            <div className="mb-4 flex gap-4 text-xs text-slate-500">
              <span><span className="diff-added px-1">texto adicionado</span></span>
              <span><span className="diff-removed px-1">texto removido</span></span>
            </div>
            <pre className="font-sans text-[15px] leading-7 whitespace-pre-wrap text-slate-800">
              {parts.map((p, i) => (
                <span key={i} className={p.added ? "diff-added" : p.removed ? "diff-removed" : undefined}>
                  {p.value}
                </span>
              ))}
            </pre>
          </Card>
          <details className="group">
            <summary className="mb-3 cursor-pointer text-sm font-medium text-brand-700">Ver como o documento fica com a alteração</summary>
            <article className="mx-auto max-w-[850px] rounded-lg bg-white px-8 py-10 shadow-sm ring-1 ring-slate-200 sm:px-16 sm:py-14">
              <div className="doc-content" dangerouslySetInnerHTML={{ __html: request.contentHtml ?? "" }} />
            </article>
          </details>
        </>
      ) : (
        <Card>
          <CardHeader title="Arquivos" description="Baixe os dois para comparar." />
          <ul className="divide-y divide-slate-100 text-sm">
            <FileRow label={`Atual (${versionLabel(request.baseVersion)})`} name={request.baseVersion.fileName} size={request.baseVersion.fileSize} href={`/api/files/${request.baseVersion.id}`} />
            <FileRow label="Proposto" name={request.fileName} size={request.fileSize} href={`/api/change-requests/${request.id}/file`} />
          </ul>
        </Card>
      )}
    </>
  );
}

function FileRow({ label, name, size, href }: { label: string; name: string | null; size: number | null; href: string }) {
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <FileText className="h-5 w-5 text-slate-400" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="truncate text-slate-900">{name ?? "—"} <span className="text-xs text-slate-500">· {formatBytes(size)}</span></p>
      </div>
      <a href={href} className={buttonClass("secondary", "sm")}>
        <Download className="h-4 w-4" /> Baixar
      </a>
    </li>
  );
}
