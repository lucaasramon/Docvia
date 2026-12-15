import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Download, GitCompare, History } from "lucide-react";
import { db } from "@/lib/db";
import { getDocumentContext } from "@/lib/queries";
import { formatDateTime, versionLabel } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";
import { DocumentBody } from "@/components/document/document-body";
import { VersionHistory } from "@/components/document/version-history";
import { RestoreButton } from "@/components/document/restore-button";
import { ExportMenu } from "@/components/document/export-menu";

export default async function VersionPage({ params }: PageProps<"/documents/[documentId]/versions/[versionId]">) {
  const { documentId, versionId } = await params;
  const { document: doc, access } = await getDocumentContext(documentId);
  const version = await db.documentVersion.findFirst({
    where: { id: versionId, documentId },
    include: { createdBy: { select: { name: true } } },
  });
  if (!version) notFound();
  const latest = doc.versions[0];
  if (latest.id === version.id) redirect(`/documents/${documentId}`);

  const label = versionLabel(version);

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Projetos", href: "/projects" },
          { label: doc.project.name, href: `/projects/${doc.project.id}` },
          { label: doc.code, href: `/documents/${doc.id}` },
          { label },
        ]}
        title={doc.title}
        badge={<span className="rounded bg-amber-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-amber-800 ring-1 ring-amber-200">{label}</span>}
        actions={
          <div className="no-print flex flex-wrap items-center gap-2">
            <Link href={`/documents/${doc.id}`} className={buttonClass("secondary")}>
              <ArrowLeft className="h-4 w-4" /> Versão atual
            </Link>
            <Link href={`/documents/${doc.id}/compare?from=${version.id}&to=${latest.id}`} className={buttonClass("secondary")}>
              <GitCompare className="h-4 w-4" /> Comparar com a atual
            </Link>
            {doc.kind === "ARQUIVO" ? (
              <a href={`/api/files/${version.id}`} className={buttonClass("secondary")}>
                <Download className="h-4 w-4" /> Baixar
              </a>
            ) : (
              <ExportMenu documentId={doc.id} versionId={version.id} />
            )}
            {access.canEdit && doc.project.status === "ATIVO" && <RestoreButton versionId={version.id} label={label} needsApproval={!access.canManage} />}
          </div>
        }
      />
      <div className="no-print mb-4 flex items-start gap-3 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
        <History className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          Você está visualizando uma <strong>versão anterior ({label})</strong>, publicada por {version.createdBy.name} em {formatDateTime(version.createdAt)}. A versão atual é{" "}
          <strong>{versionLabel(latest)}</strong>.
          <p className="mt-1 text-amber-800">Alteração: “{version.changeSummary}”</p>
        </div>
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0">
          <DocumentBody version={version} />
        </div>
        <aside className="no-print">
          <Card>
            <CardHeader title="Histórico de versões" />
            <VersionHistory documentId={doc.id} versions={doc.versions} activeId={version.id} />
          </Card>
        </aside>
      </div>
    </>
  );
}
