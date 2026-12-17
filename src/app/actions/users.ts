"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { limitBlock } from "@/lib/plan";
import { createSession, hashPassword, requireAdmin, requireUser, verifyPassword } from "@/lib/auth";
import type { ActionResult } from "./types";

const createUserSchema = z.object({
  name: z.string().trim().min(3, "Informe o nome completo."),
  email: z.string().trim().toLowerCase().email("E-mail inválido."),
  department: z.string().trim().max(120).optional(),
  role: z.enum(["ADMIN", "MEMBER"]),
  password: z.string().min(8, "A senha inicial precisa ter ao menos 8 caracteres."),
});

export async function createUser(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = createUserSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const exists = await db.user.findUnique({ where: { email: parsed.data.email } });
  if (exists) return { ok: false, error: "Já existe um usuário com este e-mail." };
  const blocked = await limitBlock(admin.organizationId, "users");
  if (blocked) return { ok: false, error: blocked };
  await db.user.create({
    data: {
      organizationId: admin.organizationId,
      name: parsed.data.name,
      email: parsed.data.email,
      department: parsed.data.department || null,
      role: parsed.data.role,
      passwordHash: await hashPassword(parsed.data.password),
    },
  });
  revalidatePath("/admin/users");
  return { ok: true, message: "Usuário criado." };
}

export async function toggleUserActive(userId: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (admin.id === userId) return { ok: false, error: "Você não pode desativar a si mesmo." };
  const user = await db.user.findFirst({ where: { id: userId, organizationId: admin.organizationId } });
  if (!user) return { ok: false, error: "Usuário não encontrado." };
  if (!user.active) {
    const blocked = await limitBlock(admin.organizationId, "users");
    if (blocked) return { ok: false, error: blocked };
  }
  await db.user.update({ where: { id: userId }, data: { active: !user.active } });
  revalidatePath("/admin/users");
  return { ok: true, message: user.active ? "Usuário desativado." : "Usuário reativado." };
}

export async function setUserRole(userId: string, role: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (admin.id === userId) return { ok: false, error: "Você não pode alterar o próprio perfil." };
  const parsed = z.enum(["ADMIN", "MEMBER"]).safeParse(role);
  if (!parsed.success) return { ok: false, error: "Perfil inválido." };
  const target = await db.user.findFirst({ where: { id: userId, organizationId: admin.organizationId }, select: { id: true } });
  if (!target) return { ok: false, error: "Usuário não encontrado." };
  await db.user.update({ where: { id: userId }, data: { role: parsed.data } });
  revalidatePath("/admin/users");
  return { ok: true, message: "Perfil atualizado." };
}

export async function changeOwnPassword(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = z
    .object({
      current: z.string().min(1, "Informe a senha atual."),
      next: z.string().min(8, "A nova senha precisa ter ao menos 8 caracteres."),
      confirm: z.string(),
    })
    .refine((d) => d.next === d.confirm, { message: "A confirmação não confere." })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const record = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(parsed.data.current, record.passwordHash))) {
    return { ok: false, error: "Senha atual incorreta." };
  }
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(parsed.data.next), passwordChangedAt: new Date() } });
  // Encerra as outras sessões e mantém esta.
  await createSession({ id: user.id, role: user.role });
  return { ok: true, message: "Senha alterada com sucesso." };
}
