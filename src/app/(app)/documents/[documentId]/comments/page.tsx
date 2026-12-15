import type { Metadata } from "next";
import { getDocumentComments, getDocumentContext } from "@/lib/queries";
import { versionLabel } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { DocumentTabs } from "@/components/document/document-tabs";
import { CommentsBoard } from "@/components/document/comments-board";

export const metadata: Metadata = { title: "Comentários do documento" };

export default async function DocumentCommentsPage({ params }: PageProps<"/documents/[documentId]/comments">) {
  const { documentId } = await params;
  const { document: doc, access, user } = await getDocumentContext(documentId);
  const comments = await getDocumentComments(documentId);
  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Projetos", href: "/projects" },
          { label: doc.project.name, href: `/projects/${doc.project.id}` },
          { label: doc.code, href: `/documents/${doc.id}` },
          { label: "Comentários" },
        ]}
        title={doc.title}
        badge={
          <>
            <span className="rounded bg-brand-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-brand-700 ring-1 ring-brand-200">{versionLabel(doc.versions[0])}</span>
            <StatusBadge status={doc.status} />
          </>
        }
      />
      <DocumentTabs documentId={doc.id} active="comments" />
      <CommentsBoard
        documentId={doc.id}
        comments={comments}
        canResolve={access.canEdit}
        currentUser={{ id: user.id, name: user.name }}
        isDocumentOwner={doc.createdById === user.id || access.canManage}
      />
    </>
  );
}
