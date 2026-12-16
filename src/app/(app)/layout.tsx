import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Sidebar } from "@/components/sidebar";
import { Topbar } from "@/components/topbar";
import { BackgroundJobsWatcher } from "@/components/background-jobs-watcher";
import { visibleProjects } from "@/lib/permissions";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const [favorites, memberships] = await Promise.all([
    db.favorite.findMany({
      where: { userId: user.id, project: visibleProjects(user) },
      include: { project: { select: { id: true, name: true, code: true } } },
      orderBy: { createdAt: "asc" },
    }),
    db.projectMember.findMany({
      where: { userId: user.id, project: { status: "ATIVO" } },
      include: { project: { select: { id: true, name: true, code: true } } },
      orderBy: { project: { updatedAt: "desc" } },
      take: 8,
    }),
  ]);

  return (
    <div className="flex min-h-screen">
      <Sidebar
        user={user}
        favorites={favorites.map((f) => f.project)}
        projects={memberships.map((m) => m.project)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar user={user} />
        <BackgroundJobsWatcher />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
