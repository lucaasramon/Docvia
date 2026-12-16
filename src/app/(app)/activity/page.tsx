import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ActivityFeed } from "@/components/activity-feed";
import { visibleProjects } from "@/lib/permissions";

export const metadata: Metadata = { title: "Atividade" };

export default async function ActivityPage() {
  const user = await requireUser();
  const projectIds =
    user.role === "ADMIN"
      ? undefined
      : (await db.projectMember.findMany({ where: { userId: user.id }, select: { projectId: true } })).map((m) => m.projectId);
  const items = await db.auditLog.findMany({
    where: projectIds
      ? { projectId: { in: projectIds }, project: visibleProjects(user) }
      : { OR: [{ project: visibleProjects(user) }, { projectId: null, user: { organizationId: user.organizationId } }] },
    include: { user: { select: { name: true } }, project: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
    take: 150,
  });
  return (
    <>
      <PageHeader
        title="Atividade recente"
        description={user.role === "ADMIN" ? "Todas as ações registradas no sistema." : "Ações nos projetos em que você participa."}
      />
      <Card>
        <ActivityFeed items={items} showProject />
      </Card>
    </>
  );
}
