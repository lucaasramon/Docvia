import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { USER_ROLES, type UserRole } from "@/lib/constants";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = { title: "Minha conta" };

export default async function AccountPage() {
  const user = await requireUser();
  return (
    <>
      <PageHeader title="Minha conta" />
      <div className="grid max-w-4xl gap-6 md:grid-cols-2">
        <Card className="flex items-center gap-4 self-start p-5">
          <Avatar name={user.name} className="h-14 w-14 text-lg" />
          <div>
            <p className="font-semibold text-slate-900">{user.name}</p>
            <p className="text-sm text-slate-500">{user.email}</p>
            <p className="text-sm text-slate-500">{user.department ?? "—"} · {USER_ROLES[user.role as UserRole]}</p>
          </div>
        </Card>
        <Card>
          <CardHeader title="Alterar senha" />
          <ChangePasswordForm />
        </Card>
      </div>
    </>
  );
}
