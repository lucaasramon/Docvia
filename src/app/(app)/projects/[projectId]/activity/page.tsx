import { db } from "@/lib/db";
import { getProjectContext } from "@/lib/queries";
import { Card, CardHeader } from "@/components/ui/card";
import { ActivityFeed } from "@/components/activity-feed";

export default async function ProjectActivityPage({ params }: PageProps<"/projects/[projectId]/activity">) {
  const { projectId } = await params;
  await getProjectContext(projectId);
  const items = await db.auditLog.findMany({
    where: { projectId },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return (
    <Card>
      <CardHeader title="Trilha de auditoria" description="Registro de todas as ações realizadas neste projeto." />
      <ActivityFeed items={items} />
    </Card>
  );
}
