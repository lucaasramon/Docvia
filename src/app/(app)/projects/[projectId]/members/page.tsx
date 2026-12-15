import { db } from "@/lib/db";
import { getProjectContext } from "@/lib/queries";
import { Card, CardHeader } from "@/components/ui/card";
import { MembersManager } from "./members-manager";

export default async function MembersPage({ params }: PageProps<"/projects/[projectId]/members">) {
  const { projectId } = await params;
  const { access, user } = await getProjectContext(projectId);
  const [members, users] = await Promise.all([
    db.projectMember.findMany({
      where: { projectId },
      include: { user: { select: { id: true, name: true, email: true, department: true } } },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    }),
    access.canManage
      ? db.user.findMany({ where: { active: true, organizationId: user.organizationId }, select: { id: true, name: true, email: true }, orderBy: { name: "asc" } })
      : Promise.resolve([]),
  ]);
  const memberIds = new Set(members.map((m) => m.userId));
  return (
    <Card>
      <CardHeader
        title="Membros do projeto"
        description={access.canManage ? "Escolha quem pode editar os documentos deste projeto mudando o papel de cada pessoa." : "Quem participa deste projeto e o que cada um pode fazer."}
      />
      <dl className="grid gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="font-medium text-slate-900">Responsável</dt>
          <dd className="text-slate-600">Edita e publica direto. Recebe e aprova (ou recusa) as alterações dos editores.</dd>
        </div>
        <div>
          <dt className="font-medium text-slate-900">Editor</dt>
          <dd className="text-slate-600">Pode editar os documentos, mas cada alteração só vira nova versão depois que um responsável aprovar.</dd>
        </div>
        <div>
          <dt className="font-medium text-slate-900">Leitor</dt>
          <dd className="text-slate-600">Não edita. Só visualiza e comenta.</dd>
        </div>
      </dl>
      <MembersManager
        projectId={projectId}
        currentUserId={user.id}
        canManage={access.canManage}
        members={members.map((m) => ({ id: m.id, role: m.role, user: m.user }))}
        candidates={users.filter((u) => !memberIds.has(u.id))}
      />
    </Card>
  );
}
