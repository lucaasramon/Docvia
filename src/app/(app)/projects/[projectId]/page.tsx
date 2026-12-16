import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getProjectContext } from "@/lib/queries";
import { getCurrentUser } from "@/lib/auth";
import { versionLabel } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { DocumentsTable, type DocumentRow } from "@/components/documents-table";
import { NewDocumentDialog } from "@/components/new-document-dialog";
import { listTemplateCards } from "@/lib/template-library";
import { isLockActive } from "@/lib/documents";
import { getPlanFlags } from "@/lib/plan";
import { AskAiButton } from "@/components/ask-ai";
import { MeetingImport } from "@/components/meeting-import";
import { visibleProjects } from "@/lib/permissions";

export async function generateMetadata({ params }: PageProps<"/projects/[projectId]">): Promise<Metadata> {
  const { projectId } = await params;
  const viewer = await getCurrentUser();
  const p = viewer ? await db.project.findFirst({ where: { id: projectId, ...visibleProjects(viewer) }, select: { name: true } }) : null;
  return { title: p?.name ?? "Projeto" };
}

export default async function ProjectDocumentsPage({ params }: PageProps<"/projects/[projectId]">) {
  const { projectId } = await params;
  const { project, access, user } = await getProjectContext(projectId);
  const aiOn = (await getPlanFlags(user.organizationId)).aiConfigured;

  const documents = await db.document.findMany({
    where: { projectId, deletedAt: null },
    include: {
      lockedBy: { select: { name: true } },
      _count: { select: { versions: true } },
      versions: {
        orderBy: [{ major: "desc" }, { minor: "desc" }],
        take: 1,
        select: { id: true, major: true, minor: true, createdAt: true, createdBy: { select: { name: true } } },
      },
    },
  });

  const rows: DocumentRow[] = documents.map((d) => {
    const latest = d.versions[0];
    const lockActive = isLockActive(d.lockedAt);
    return {
      id: d.id,
      code: d.code,
      title: d.title,
      category: d.category,
      kind: d.kind,
      status: d.status,
      tags: d.tags ? d.tags.split(",") : [],
      version: latest ? versionLabel(latest) : "—",
      versionCount: d._count.versions,
      latestVersionId: latest?.id ?? null,
      updatedAt: (latest?.createdAt ?? d.updatedAt).toISOString(),
      updatedBy: latest?.createdBy.name ?? "—",
      lockedBy: lockActive ? (d.lockedBy?.name ?? null) : null,
    };
  });

  const canEdit = access.canEdit && project.status === "ATIVO";
  return (
    <Card>
      <div className="flex items-center justify-between gap-4 px-4 pt-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Documentos do projeto</h2>
          <p className="text-xs text-slate-500">Cada alteração gera uma nova versão — as anteriores continuam disponíveis.</p>
        </div>
        <div className="flex items-center gap-2">
          {aiOn && rows.length > 0 && (
            <AskAiButton
              label="Perguntar à IA"
              title={`Pergunte aos documentos de ${project.name}`}
              projectId={project.id}
              docs={rows.map((r) => ({ code: r.code, id: r.id }))}
              placeholder="Ex.: Quais são os requisitos de pagamento? Quem aprovou a arquitetura?"
              suggestions={[
                "Faça um resumo do projeto com base nos documentos",
                "Quais decisões já foram tomadas e quais estão pendentes?",
                "Existe alguma contradição entre os documentos?",
                "O que ainda está marcado como [A DEFINIR]?",
              ]}
            />
          )}
          {canEdit && aiOn && rows.length > 0 && <MeetingImport projectId={project.id} />}
          {canEdit && <NewDocumentDialog projectId={project.id} templates={await listTemplateCards(project.organizationId, [project.id])} />}
        </div>
      </div>
      <DocumentsTable rows={rows} canEdit={canEdit} />
    </Card>
  );
}
