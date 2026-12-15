import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getDocumentComments, getDocumentContext } from "@/lib/queries";
import { getPlanFlags } from "@/lib/plan";
import { DocumentEditor } from "@/components/editor/document-editor";

export const metadata: Metadata = { title: "Editar documento" };

export default async function EditDocumentPage({ params }: PageProps<"/documents/[documentId]/edit">) {
  const { documentId } = await params;
  const { document: doc, access, user } = await getDocumentContext(documentId);
  const flags = await getPlanFlags(user.organizationId);
  if (!access.canEdit || doc.kind !== "EDITOR" || doc.project.status !== "ATIVO") redirect(`/documents/${documentId}`);
  const [latest, comments, proposal] = await Promise.all([
    db.documentVersion.findUniqueOrThrow({ where: { id: doc.versions[0].id } }),
    getDocumentComments(documentId),
    // Proposta desta pessoa ainda pendente e feita sobre a versão atual: continua dela.
    access.canManage
      ? null
      : db.changeRequest.findFirst({
          where: { documentId, createdById: user.id, status: "PENDENTE", baseVersionId: doc.versions[0].id, contentHtml: { not: null } },
          orderBy: { createdAt: "desc" },
        }),
  ]);
  return (
    <DocumentEditor
      documentId={doc.id}
      title={doc.title}
      projectName={doc.project.name}
      baseVersion={{ id: latest.id, major: latest.major, minor: latest.minor, html: latest.contentHtml ?? "<p></p>" }}
      currentUserId={user.id}
      canModerate={access.canManage}
      comments={comments}
      aiEnabled={flags.aiConfigured}
      category={doc.category}
      needsApproval={!access.canManage}
      pendingProposal={
        proposal
          ? {
              id: proposal.id,
              html: proposal.contentHtml ?? "<p></p>",
              changeSummary: proposal.changeSummary,
              bump: proposal.bump === "major" ? "major" : "minor",
              createdAt: proposal.createdAt.toISOString(),
            }
          : null
      }
    />
  );
}
