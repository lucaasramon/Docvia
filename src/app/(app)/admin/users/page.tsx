import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { NewUserForm, UserRowActions } from "./user-forms";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Usuários" };

export default async function UsersPage() {
  const admin = await requireAdmin();
  const users = await db.user.findMany({
    where: { organizationId: admin.organizationId },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { _count: { select: { memberships: true, versions: true } } },
  });
  return (
    <>
      <PageHeader title="Usuários" description="Gerencie quem tem acesso ao Docvia." />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader title={`${users.length} usuário(s)`} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-5 py-2.5 font-semibold">Nome</th>
                  <th className="px-3 py-2.5 font-semibold">Área</th>
                  <th className="px-3 py-2.5 font-semibold">Projetos</th>
                  <th className="px-3 py-2.5 font-semibold">Versões</th>
                  <th className="px-3 py-2.5 font-semibold">Desde</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Perfil</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className={u.active ? "" : "opacity-50"}>
                    <td className="px-5 py-3">
                      <span className="flex items-center gap-2.5">
                        <Avatar name={u.name} />
                        <span>
                          <span className="block font-medium text-slate-900">{u.name} {!u.active && <Badge>inativo</Badge>}</span>
                          <span className="block text-xs text-slate-500">{u.email}</span>
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-3 text-slate-600">{u.department ?? "—"}</td>
                    <td className="px-3 py-3 text-slate-600">{u._count.memberships}</td>
                    <td className="px-3 py-3 text-slate-600">{u._count.versions}</td>
                    <td className="px-3 py-3 text-slate-600">{formatDate(u.createdAt)}</td>
                    <td className="px-5 py-3">
                      <UserRowActions userId={u.id} role={u.role} active={u.active} isSelf={u.id === admin.id} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card className="self-start">
          <CardHeader title="Novo usuário" description="Informe uma senha inicial; a pessoa pode trocá-la em Minha conta." />
          <NewUserForm />
        </Card>
      </div>
    </>
  );
}
