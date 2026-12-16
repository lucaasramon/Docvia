import Link from "next/link";
import type { Metadata } from "next";
import { FolderKanban, Users, FileText, Lock } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { PageHeader } from "@/components/ui/page-header";
import { NewProjectDialog } from "@/components/new-project-dialog";
import { FavoriteButton } from "@/components/favorite-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PROJECT_ROLES, type ProjectRole } from "@/lib/constants";
import { cn, timeAgo } from "@/lib/utils";
import { visibleProjects } from "@/lib/permissions";

export const metadata: Metadata = { title: "Projetos" };

export default async function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  const user = await requireUser();
  const { filter = "mine", q = "" } = (await searchParams) as { filter?: string; q?: string };

  const projects = await db.project.findMany({
    where: {
      ...visibleProjects(user),
      status: filter === "archived" ? "ARQUIVADO" : "ATIVO",
      ...(filter === "mine" ? { members: { some: { userId: user.id } } } : {}),
      ...(q ? { OR: [{ name: { contains: q } }, { code: { contains: q } }, { description: { contains: q } }] } : {}),
    },
    include: {
      _count: { select: { documents: { where: { deletedAt: null } }, members: true } },
      members: { where: { userId: user.id }, select: { role: true } },
      favorites: { where: { userId: user.id }, select: { id: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  // Responsáveis (donos) de cada projeto, para mostrar no card.
  const owners = await db.projectMember.findMany({
    where: { projectId: { in: projects.map((p) => p.id) }, role: "OWNER" },
    select: { projectId: true, user: { select: { name: true } } },
    orderBy: { createdAt: "asc" },
  });
  const ownersByProject = new Map<string, string[]>();
  for (const o of owners) ownersByProject.set(o.projectId, [...(ownersByProject.get(o.projectId) ?? []), o.user.name]);

  const tabs = [
    { key: "mine", label: "Meus projetos" },
    { key: "all", label: "Todos" },
    { key: "archived", label: "Arquivados" },
  ];

  return (
    <>
      <PageHeader title="Projetos" description="Cada projeto agrupa sua documentação, membros e histórico." actions={<NewProjectDialog />} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg bg-slate-200/60 p-1">
          {tabs.map((t) => (
            <Link
              key={t.key}
              href={`/projects?filter=${t.key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              className={cn("rounded-md px-3 py-1 text-sm font-medium", filter === t.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900")}
            >
              {t.label}
            </Link>
          ))}
        </div>
        <form className="w-full max-w-xs">
          <input type="hidden" name="filter" value={filter} />
          <input name="q" defaultValue={q} placeholder="Buscar projeto..." className="h-9 w-full rounded-md bg-white px-3 text-sm ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-500 focus:outline-none" />
        </form>
      </div>

      {projects.length === 0 ? (
        <Card>
          <EmptyState icon={<FolderKanban className="h-5 w-5" />} title="Nenhum projeto encontrado" description={filter === "mine" ? "Crie um projeto ou peça para ser adicionado a um existente." : undefined} />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => (
            <Link key={p.id} href={`/projects/${p.id}`}>
              <Card className="flex h-full flex-col p-5 transition hover:shadow-md hover:ring-brand-200">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-400">{p.code}</span>
                    {p.restricted && <Badge><Lock className="h-3 w-3" /> Restrito</Badge>}
                  </span>
                  <FavoriteButton projectId={p.id} isFavorite={p.favorites.length > 0} />
                </div>
                <h3 className="font-semibold text-slate-900">{p.name}</h3>
                <p className="mt-1 line-clamp-2 flex-1 text-sm text-slate-500">{p.description || "Sem descrição."}</p>
                <OwnerLine names={ownersByProject.get(p.id) ?? []} />
                <div className="mt-4 flex items-center gap-4 text-xs text-slate-500">
                  <span className="flex items-center gap-1"><FileText className="h-3.5 w-3.5" /> {p._count.documents}</span>
                  <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {p._count.members}</span>
                  <span className="ml-auto">{timeAgo(p.updatedAt)}</span>
                  {p.members[0] && <Badge>{PROJECT_ROLES[p.members[0].role as ProjectRole]}</Badge>}
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

function OwnerLine({ names }: { names: string[] }) {
  if (!names.length) {
    return <p className="mt-3 text-xs text-slate-400">Sem responsável definido</p>;
  }
  const [first, ...rest] = names;
  return (
    <div className="mt-3 flex items-center gap-2 text-xs text-slate-600" title={`Responsável: ${names.join(", ")}`}>
      <Avatar name={first} className="h-6 w-6 text-[10px]" />
      <span className="min-w-0 truncate">
        <span className="text-slate-400">Responsável:</span> <span className="font-medium text-slate-800">{first}</span>
        {rest.length > 0 && <span className="text-slate-400"> +{rest.length}</span>}
      </span>
    </div>
  );
}
