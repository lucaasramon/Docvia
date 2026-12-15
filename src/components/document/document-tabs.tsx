import Link from "next/link";
import { FileText, MessageSquare, PenLine, Workflow } from "lucide-react";
import { db } from "@/lib/db";
import { cn } from "@/lib/utils";

/** Abas do documento (componente do servidor: busca os números de cada aba). */
export async function DocumentTabs({ documentId, active }: { documentId: string; active: "document" | "comments" | "signatures" | "bpmn" }) {
  const [openComments, totalComments, pendingSignatures, bpmnRunning] = await Promise.all([
    db.comment.count({ where: { documentId, parentId: null, resolved: false } }),
    db.comment.count({ where: { documentId, parentId: null } }),
    db.signatureSigner.count({ where: { status: "PENDENTE", request: { documentId, status: "EM_ANDAMENTO" } } }),
    db.bpmnDiagram.count({ where: { documentId, status: { in: ["NA_FILA", "PROCESSANDO"] } } }),
  ]);
  const tabs = [
    { key: "document", href: `/documents/${documentId}`, label: "Documento", icon: FileText, badge: null },
    {
      key: "comments",
      href: `/documents/${documentId}/comments`,
      label: "Comentários",
      icon: MessageSquare,
      badge: totalComments ? { text: openComments ? `${openComments} em aberto` : String(totalComments), tone: openComments ? "amber" : "slate" } : null,
    },
    {
      key: "signatures",
      href: `/documents/${documentId}/signatures`,
      label: "Assinaturas",
      icon: PenLine,
      badge: pendingSignatures ? { text: `${pendingSignatures} pendente(s)`, tone: "sky" } : null,
    },
    {
      key: "bpmn",
      href: `/documents/${documentId}/bpmn`,
      label: "BPMN",
      icon: Workflow,
      badge: bpmnRunning ? { text: "gerando…", tone: "violet" } : null,
    },
  ] as const;

  return (
    <nav className="no-print mb-5 flex gap-1 overflow-x-auto border-b border-slate-200" aria-label="Seções do documento">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={active === t.key ? "page" : undefined}
          className={cn(
            "-mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap",
            active === t.key ? "border-brand-600 text-brand-700" : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800",
          )}
        >
          <t.icon className="h-4 w-4" />
          {t.label}
          {t.badge && (
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[11px] font-medium",
                t.badge.tone === "amber" ? "bg-amber-100 text-amber-800" : t.badge.tone === "sky" ? "bg-sky-100 text-sky-800" : t.badge.tone === "violet" ? "animate-pulse bg-violet-100 text-violet-800" : "bg-slate-100 text-slate-600",
              )}
            >
              {t.badge.text}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
