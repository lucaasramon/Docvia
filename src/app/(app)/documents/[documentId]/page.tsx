import Link from "next/link";
import type { Metadata } from "next";
import { Clock, Download, FilePenLine, GitCompare, Lock } from "lucide-react";
import { db } from "@/lib/db";
import { getDocumentComments, getDocumentContext } from "@/lib/queries";
import { DOCUMENT_CATEGORIES, DOCUMENT_KINDS, type DocumentCategory, type DocumentKind } from "@/lib/constants";
import { isLockActive } from "@/lib/documents";
import { formatDate, formatDateTime, versionLabel } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { DocumentBody } from "@/components/document/document-body";
import { CommentableBody } from "@/components/document/commentable-body";
import { VersionHistory } from "@/components/document/version-history";
import { StatusControl } from "@/components/document/status-control";
import { DocumentMenu } from "@/components/document/document-menu";
import { UploadVersionDialog } from "@/components/document/upload-version-dialog";
import { Comments } from "@/components/document/comments";
import { ExportMenu } from "@/components/document/export-menu";
import { ShareDialog } from "@/components/document/share-dialog";
import { getActiveShareLinks } from "@/lib/share";
import { MarkAsRead } from "@/components/document/mark-as-read";
import { ChangesSinceRead } from "@/components/document/changes-since-read";
import { CommentHighlightStyles } from "@/components/document/comment-highlight-styles";
import { AskAiButton } from "@/components/ask-ai";
import { getPlanFlags } from "@/lib/plan";
import { buildOutline } from "@/lib/outline";
import { getPassage } from "@/lib/passages";
import { PassageFocus } from "@/components/document/passage-focus";
import { DocumentTabs } from "@/components/document/document-tabs";
import { PermanentLinks } from "@/components/document/permanent-links";
import { getCurrentUser } from "@/lib/auth";
import { visibleProjects } from "@/lib/permissions";

export async function generateMetadata({ params }: PageProps<"/documents/[documentId]">): Promise<Metadata> {
  const { documentId } = await params;
  const viewer = await getCurrentUser();
  const d = viewer ? await db.document.findFirst({ where: { id: documentId, project: visibleProjects(viewer) }, select: { title: true } }) : null;
  return { title: d?.title ?? "Documento" };
}

export default async function DocumentPage({ params, searchParams }: PageProps<"/documents/[documentId]">) {
  const { documentId } = await params;
  const { upload, perguntas, trecho, cita } = await searchParams;
  const { document: doc, access, user } = await getDocumentContext(documentId);
  const flags = await getPlanFlags(user.organizationId);
  const aiOn = flags.aiConfigured;
  const latestMeta = doc.versions[0];
  const [latest, comments, shareLinks, lastRead, pendingChanges, passage] = await Promise.all([
    db.documentVersion.findUniqueOrThrow({ where: { id: latestMeta.id } }),
    getDocumentComments(documentId),
    getActiveShareLinks(documentId),
    db.documentRead.findUnique({ where: { userId_documentId: { userId: user.id, documentId } } }),
    db.changeRequest.findMany({
      where: { documentId, status: "PENDENTE" },
      include: { createdBy: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    getPassage(trecho, documentId),
  ]);
  // "?cita=…": trecho citado (ex.: no desenho BPMN). Não precisa existir exatamente: a tela acha o parágrafo mais parecido.
  const citedPassage = !passage && typeof cita === "string" && cita.trim().length >= 8 ? { quote: cita.trim().slice(0, 500), prefix: "", suffix: "" } : null;

  // "O que mudou desde a sua última leitura": versões publicadas depois da que a pessoa viu.
  const readIndex = lastRead ? doc.versions.findIndex((v) => v.id === lastRead.versionId) : -1;
  const newVersions = readIndex > 0 ? doc.versions.slice(0, readIndex) : [];
  const readVersion = readIndex > 0 ? doc.versions[readIndex] : null;
  const readHtml =
    readVersion && latest.contentHtml !== null
      ? (await db.documentVersion.findUnique({ where: { id: readVersion.id }, select: { contentHtml: true } }))?.contentHtml ?? null
      : null;

  const editable = access.canEdit && doc.project.status === "ATIVO";
  const outlined = latest.contentHtml ? buildOutline(latest.contentHtml) : null;
  const lockActive = isLockActive(doc.lockedAt);
  const lockedByOther = lockActive && doc.lockedBy?.id !== user.id;

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Projetos", href: "/projects" },
          { label: doc.project.name, href: `/projects/${doc.project.id}` },
          { label: doc.code },
        ]}
        title={doc.title}
        badge={
          <>
            <span className="rounded bg-brand-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-brand-700 ring-1 ring-brand-200">{versionLabel(latest)}</span>
            <StatusBadge status={doc.status} />
          </>
        }
        description={doc.description}
        actions={
          <div className="no-print flex flex-wrap items-center gap-2">
            {aiOn && doc.kind === "EDITOR" && (
              <AskAiButton
                label="Perguntar à IA"
                title={`Pergunte sobre ${doc.code} — ${doc.title}`}
                projectId={doc.project.id}
                documentId={doc.id}
                docs={[{ code: doc.code, id: doc.id }]}
                placeholder="Ex.: Qual é o prazo? Quais são os riscos citados?"
                suggestions={["Resuma este documento em 5 tópicos", "Quais pontos ainda estão em aberto?", "Explique este documento para alguém novo na equipe"]}
              />
            )}
            {doc.versions.length > 1 && (
              <Link href={`/documents/${doc.id}/compare`} className={buttonClass("secondary")}>
                <GitCompare className="h-4 w-4" /> Comparar versões
              </Link>
            )}
            {doc.kind === "ARQUIVO" ? (
              <a href={`/api/files/${latest.id}`} className={buttonClass("secondary")}>
                <Download className="h-4 w-4" /> Baixar
              </a>
            ) : (
              <ExportMenu documentId={doc.id} />
            )}
            <ShareDialog
              documentId={doc.id}
              documentTitle={`${doc.code} — ${doc.title}`}
              latestVersion={{ id: latest.id, label: versionLabel(latest) }}
              links={shareLinks}
              canCreate={(access.canEdit || access.canManage) && flags.publicLinks}
              planNotice={flags.publicLinks ? undefined : `Links públicos não fazem parte do plano ${flags.label}.`}
              canManage={access.canManage}
              currentUserId={user.id}
              questionsAvailable={aiOn && doc.kind === "EDITOR"}
              initialOpen={typeof perguntas === "string"}
              focusLinkId={typeof perguntas === "string" ? perguntas : undefined}
            />
            {editable && doc.kind === "EDITOR" && !lockedByOther && (
              <Link href={`/documents/${doc.id}/edit`} className={buttonClass("primary")}>
                <FilePenLine className="h-4 w-4" /> Editar documento
              </Link>
            )}
            {editable && doc.kind === "ARQUIVO" && <UploadVersionDialog documentId={doc.id} currentVersion={latest} defaultOpen={upload === "1"} needsApproval={!access.canManage} />}
            <DocumentMenu doc={doc} canEdit={editable} canManage={access.canManage} isLocked={lockActive} />
          </div>
        }
      />

      <DocumentTabs documentId={doc.id} active="document" />

      {lockedByOther && (
        <div className="no-print mb-4 flex items-center gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
          <Lock className="h-4 w-4" />
          <span>
            <strong>{doc.lockedBy?.name}</strong> está editando este documento desde {formatDateTime(doc.lockedAt!)}. A edição fica liberada quando a pessoa publicar a versão ou sair do editor.
          </span>
        </div>
      )}

      {pendingChanges.length > 0 && (
        <div className="no-print mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <p className="flex items-center gap-2 font-medium">
            <Clock className="h-4 w-4" />
            {access.canManage
              ? `${pendingChanges.length} alteração(ões) aguardando a sua aprovação`
              : `${pendingChanges.length} alteração(ões) aguardando a aprovação do responsável`}
          </p>
          <ul className="mt-2 space-y-1">
            {pendingChanges.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-2">
                <span>
                  <strong>{c.createdBy.name}</strong> · {formatDateTime(c.createdAt)} · “{c.changeSummary}”
                  {c.baseVersionId !== latest.id && <span className="ml-1 text-rose-700">(feita sobre uma versão antiga)</span>}
                </span>
                <Link href={`/documents/${doc.id}/changes/${c.id}`} className="font-medium text-amber-950 underline">
                  {access.canManage ? "Revisar e aprovar" : "Ver alteração"}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0">
          <CommentHighlightStyles resolvedIds={comments.filter((c) => c.resolved).map((c) => c.id)} />
          <MarkAsRead documentId={doc.id} versionId={latest.id} />
          {readVersion && lastRead && (
            <ChangesSinceRead
              documentId={doc.id}
              readVersion={{ id: readVersion.id, label: versionLabel(readVersion) }}
              readAt={lastRead.readAt.toISOString()}
              newVersions={newVersions.map((v) => ({ id: v.id, label: versionLabel(v), changeSummary: v.changeSummary, author: v.createdBy.name, createdAt: v.createdAt.toISOString() }))}
              latestId={latest.id}
              canHighlight={readHtml !== null}
              aiEnabled={aiOn}
            />
          )}
          {outlined ? (
            <>
              <p className="no-print mb-2 text-center text-xs text-slate-500">Dúvida sobre alguma parte? Selecione o trecho e clique em “Comentar”. Para saber por que um parágrafo está assim, use o ícone de relógio ao lado dele.</p>
              <CommentableBody
                html={outlined.html}
                documentId={doc.id}
                versionId={latest.id}
                comments={comments}
                changedSinceHtml={readHtml}
                passageLinks={{
                  canCreatePublic: access.canEdit || access.canManage,
                  publicLinks: shareLinks.map((l) => ({
                    id: l.id,
                    label: [
                      `Criado por ${l.createdBy}`,
                      l.pinnedVersion ? `mostra a ${l.pinnedVersion}` : null,
                      l.expiresAt ? `válido até ${formatDate(l.expiresAt)}` : "sem prazo",
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  })),
                }}
              />
              {(passage ?? citedPassage) && <PassageFocus anchor={(passage ?? citedPassage)!} containerSelector="#doc-body .doc-content" />}
            </>
          ) : (
            <DocumentBody version={latest} highlightComments />
          )}
        </div>
        <aside className="no-print space-y-6">
          {outlined && outlined.outline.length >= 3 && (
            <Card>
              <CardHeader title="Sumário" description={`${outlined.words.toLocaleString("pt-BR")} palavras · cerca de ${outlined.readingMinutes} min de leitura`} />
              <nav className="max-h-80 overflow-y-auto px-3 py-3 text-sm">
                {outlined.outline.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className="block truncate rounded px-2 py-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    style={{ paddingLeft: `${(item.level - 1) * 12 + 8}px` }}
                    title={item.text}
                  >
                    {item.text}
                  </a>
                ))}
              </nav>
            </Card>
          )}
          <Card>
            <CardHeader title="Detalhes" />
            <dl className="space-y-3 px-5 py-4 text-sm">
              <Row label="Status">
                <StatusControl documentId={doc.id} status={doc.status} canEdit={editable && flags.approval} canManage={access.canManage} />
              </Row>
              <Row label="Código"><span className="font-mono">{doc.code}</span></Row>
              <Row label="Categoria">{DOCUMENT_CATEGORIES[doc.category as DocumentCategory] ?? doc.category}</Row>
              <Row label="Tipo">{DOCUMENT_KINDS[doc.kind as DocumentKind]}</Row>
              <Row label="Última alteração">{formatDateTime(latest.createdAt)}</Row>
              <Row label="Alterado por">{latestMeta.createdBy.name}</Row>
              <Row label="Criado por">{doc.createdBy.name} em {formatDateTime(doc.createdAt)}</Row>
              {doc.tags && (
                <Row label="Tags">
                  <span className="flex flex-wrap justify-end gap-1">
                    {doc.tags.split(",").map((t) => (
                      <Link key={t} href={`/search?q=${encodeURIComponent(t)}`} className="rounded bg-slate-100 px-1.5 text-xs text-slate-600 hover:bg-slate-200">#{t}</Link>
                    ))}
                  </span>
                </Row>
              )}
            </dl>
          </Card>
          <Card>
            <CardHeader title="Links fixos" description="Nunca mudam e sempre levam à versão mais recente. Use em tarefas, e-mails e wikis." />
            <PermanentLinks
              links={[
                { label: "Página do documento", hint: "Para a equipe (pede login).", path: `/documents/${doc.id}` },
                ...(doc.kind === "ARQUIVO"
                  ? [{ label: "Baixar o arquivo", hint: "Sempre o arquivo da última versão.", path: `/api/documents/${doc.id}/file` }]
                  : [{ label: "Baixar em PDF", hint: "Sempre gerado a partir da última versão.", path: `/api/documents/${doc.id}/export?format=pdf` }]),
              ]}
            />
          </Card>
          <Card>
            <CardHeader title="Histórico de versões" description={`${doc.versions.length} versão(ões)`} />
            <VersionHistory documentId={doc.id} versions={doc.versions} activeId={latest.id} />
          </Card>
          <Card>
            <CardHeader title="Comentários" description={doc.kind === "EDITOR" ? "Selecione um trecho do texto para comentar ou tirar uma dúvida." : "Revisão e sugestões da equipe"} />
            <Comments
              documentId={doc.id}
              versionId={latest.id}
              canResolve={access.canEdit}
              comments={comments}
              currentUser={{ id: user.id, name: user.name }}
            />
          </Card>
        </aside>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="text-right text-slate-800">{children}</dd>
    </div>
  );
}
