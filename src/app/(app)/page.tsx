import Link from "next/link";
import { ClipboardCheck, FilePenLine, FileText, FolderKanban, History } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { ActivityFeed } from "@/components/activity-feed";
import { NewProjectDialog } from "@/components/new-project-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { timeAgo, versionLabel } from "@/lib/utils";
import { pendingChangesForApprover } from "@/lib/change-requests";
import { visibleProjects } from "@/lib/permissions";

export default async function DashboardPage() {
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN";
  const myProjectIds = (await db.projectMember.findMany({ where: { userId: user.id }, select: { projectId: true } })).map((m) => m.projectId);
  const ownerProjectIds = isAdmin
    ? undefined
    : (await db.projectMember.findMany({ where: { userId: user.id, role: "OWNER" }, select: { projectId: true } })).map((m) => m.projectId);

  const [projectCount, documentCount, myVersions, pendingReview, recentVersions, activity, pendingChanges, myProposals] = await Promise.all([
    db.project.count({ where: { id: { in: myProjectIds }, status: "ATIVO" } }),
    db.document.count({ where: { projectId: { in: myProjectIds }, deletedAt: null } }),
    db.documentVersion.count({ where: { createdById: user.id } }),
    db.document.findMany({
      where: { status: "EM_REVISAO", deletedAt: null, project: visibleProjects(user), ...(ownerProjectIds ? { projectId: { in: ownerProjectIds } } : {}) },
      include: { project: { select: { name: true } } },
      orderBy: { updatedAt: "desc" },
      take: 6,
    }),
    db.documentVersion.findMany({
      where: { document: { deletedAt: null, projectId: { in: myProjectIds } } },
      include: { document: { select: { id: true, title: true, status: true, project: { select: { name: true } } } }, createdBy: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    db.auditLog.findMany({
      where: { projectId: { in: myProjectIds } },
      include: { user: { select: { name: true } }, project: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    pendingChangesForApprover(user),
    db.changeRequest.findMany({
      where: { createdById: user.id, status: "PENDENTE", document: { deletedAt: null, project: visibleProjects(user) } },
      include: { document: { select: { id: true, code: true, title: true } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);

  const stats = [
    { label: "Projetos ativos", value: projectCount, icon: FolderKanban },
    { label: "Documentos", value: documentCount, icon: FileText },
    { label: "Aguardando aprovação", value: pendingChanges.count + pendingReview.length, icon: ClipboardCheck },
    { label: "Versões publicadas por você", value: myVersions, icon: History },
  ];

  return (
    <>
      <PageHeader title={`Olá, ${user.name.split(" ")[0]}`} description="Acompanhe a documentação dos projetos em que você participa." actions={<NewProjectDialog />} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="flex items-center gap-4 p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
              <s.icon className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-2xl font-semibold text-slate-900">{s.value}</span>
              <span className="block text-xs text-slate-500">{s.label}</span>
            </span>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardHeader title="Aguardando aprovação" description="Alterações enviadas por editores e documentos em revisão nos projetos sob sua responsabilidade." />
            {pendingChanges.items.length > 0 && (
              <ul className="divide-y divide-slate-100 border-b border-slate-100">
                {pendingChanges.items.map((c) => (
                  <li key={c.id}>
                    <Link href={`/documents/${c.document.id}/changes/${c.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-slate-900">
                          {c.createdBy.name} editou {c.document.code} — {c.document.title}
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          {c.document.project.name} · {timeAgo(c.createdAt)} · “{c.changeSummary}”
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                        <FilePenLine className="h-3 w-3" /> Alteração
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {pendingReview.length === 0 && pendingChanges.items.length === 0 ? (
              <EmptyState icon={<ClipboardCheck className="h-5 w-5" />} title="Nada pendente" description="Nenhum documento aguardando sua aprovação." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {pendingReview.map((d) => (
                  <li key={d.id}>
                    <Link href={`/documents/${d.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-slate-900">{d.title}</span>
                        <span className="block text-xs text-slate-500">{d.project.name} · atualizado {timeAgo(d.updatedAt)}</span>
                      </span>
                      <StatusBadge status={d.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {myProposals.length > 0 && (
            <Card>
              <CardHeader title="Suas alterações aguardando aprovação" description="Você recebe um aviso quando o responsável aprovar ou recusar." />
              <ul className="divide-y divide-slate-100">
                {myProposals.map((c) => (
                  <li key={c.id}>
                    <Link href={`/documents/${c.document.id}/changes/${c.id}`} className="block px-5 py-3 hover:bg-slate-50">
                      <span className="block truncate text-sm font-medium text-slate-900">{c.document.code} — {c.document.title}</span>
                      <span className="block truncate text-xs text-slate-500">enviada {timeAgo(c.createdAt)} · “{c.changeSummary}”</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card>
            <CardHeader title="Últimas versões publicadas" />
            {recentVersions.length === 0 ? (
              <EmptyState icon={<FolderKanban className="h-5 w-5" />} title="Comece criando um projeto" description="Depois adicione documentos e convide sua equipe." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentVersions.map((v) => (
                  <li key={v.id}>
                    <Link href={`/documents/${v.document.id}/versions/${v.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                      <span className="w-14 shrink-0 font-mono text-xs font-semibold text-brand-700">{versionLabel(v)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900">{v.document.title}</span>
                        <span className="block truncate text-xs text-slate-500">
                          {v.changeSummary} · {v.createdBy.name} · {timeAgo(v.createdAt)}
                        </span>
                      </span>
                      <span className="hidden text-xs text-slate-400 sm:block">{v.document.project.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <Card className="lg:col-span-2">
          <CardHeader title="Atividade recente" actions={<Link href="/activity" className="text-xs text-brand-600 hover:underline">Ver tudo</Link>} />
          <ActivityFeed items={activity} showProject />
        </Card>
      </div>
    </>
  );
}
