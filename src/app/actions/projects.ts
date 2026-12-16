"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { limitBlock } from "@/lib/plan";
import { audit } from "@/lib/audit";
import { ForbiddenError, assertCanManage, getProjectAccess } from "@/lib/permissions";
import { PROJECT_ROLES } from "@/lib/constants";
import type { ActionResult } from "./types";

const projectSchema = z.object({
  name: z.string().trim().min(3, "O nome precisa ter ao menos 3 caracteres.").max(120),
  description: z.string().trim().max(2000).optional(),
  // Caixa de seleção: o formulário só envia o campo quando está marcada.
  restricted: z.literal("on").optional(),
});

async function nextProjectCode(organizationId: string) {
  const last = await db.project.findFirst({ where: { organizationId }, orderBy: { code: "desc" }, select: { code: true } });
  const n = last ? Number(last.code.replace(/\D/g, "")) + 1 : 1;
  return `PRJ-${String(n).padStart(4, "0")}`;
}

export async function createProject(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = projectSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const blocked = await limitBlock(user.organizationId, "projects");
  if (blocked) return { ok: false, error: blocked };

  const project = await db.project.create({
    data: {
      organizationId: user.organizationId,
      code: await nextProjectCode(user.organizationId),
      name: parsed.data.name,
      description: parsed.data.description || null,
      restricted: parsed.data.restricted === "on",
      createdById: user.id,
      members: { create: { userId: user.id, role: "OWNER" } },
    },
  });
  await audit({
    userId: user.id,
    projectId: project.id,
    action: "PROJECT_CREATED",
    entityType: "PROJECT",
    entityId: project.id,
    details: { name: project.name },
  });
  redirect(`/projects/${project.id}`);
}

export async function updateProject(
  projectId: string,
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  try {
    await assertCanManage(user, projectId);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  const parsed = projectSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  await db.project.update({
    where: { id: projectId },
    data: { name: parsed.data.name, description: parsed.data.description || null, restricted: parsed.data.restricted === "on" },
  });
  await audit({ userId: user.id, projectId, action: "PROJECT_UPDATED", entityType: "PROJECT", entityId: projectId });
  revalidatePath("/", "layout");
  return { ok: true, message: "Projeto atualizado." };
}

export async function toggleArchiveProject(projectId: string): Promise<ActionResult> {
  const user = await requireUser();
  try {
    await assertCanManage(user, projectId);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  const project = await db.project.findUniqueOrThrow({ where: { id: projectId } });
  const status = project.status === "ATIVO" ? "ARQUIVADO" : "ATIVO";
  if (status === "ATIVO") {
    const blocked = await limitBlock(user.organizationId, "projects");
    if (blocked) return { ok: false, error: blocked };
  }
  await db.project.update({ where: { id: projectId }, data: { status } });
  await audit({
    userId: user.id,
    projectId,
    action: status === "ARQUIVADO" ? "PROJECT_ARCHIVED" : "PROJECT_UNARCHIVED",
    entityType: "PROJECT",
    entityId: projectId,
  });
  revalidatePath("/", "layout");
  return { ok: true, message: status === "ARQUIVADO" ? "Projeto arquivado." : "Projeto reativado." };
}

const roleSchema = z.enum(Object.keys(PROJECT_ROLES) as [string, ...string[]]);

export async function addMember(
  projectId: string,
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  try {
    await assertCanManage(user, projectId);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  const parsed = z
    .object({ userId: z.string().min(1, "Selecione um colaborador."), role: roleSchema })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const target = await db.user.findFirst({ where: { id: parsed.data.userId, organizationId: user.organizationId }, select: { id: true } });
  if (!target) return { ok: false, error: "Colaborador não encontrado." };
  const exists = await db.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: parsed.data.userId } },
  });
  if (exists) return { ok: false, error: "Este colaborador já é membro do projeto." };

  const member = await db.projectMember.create({
    data: { projectId, userId: parsed.data.userId, role: parsed.data.role },
    include: { user: { select: { name: true } } },
  });
  await audit({
    userId: user.id,
    projectId,
    action: "MEMBER_ADDED",
    entityType: "MEMBER",
    entityId: member.id,
    details: { member: member.user.name, role: member.role },
  });
  revalidatePath(`/projects/${projectId}`, "layout");
  return { ok: true, message: `${member.user.name} adicionado(a) ao projeto.` };
}

export async function updateMemberRole(memberId: string, role: string): Promise<ActionResult> {
  const user = await requireUser();
  const member = await db.projectMember.findUniqueOrThrow({
    where: { id: memberId },
    include: { user: { select: { name: true } } },
  });
  try {
    await assertCanManage(user, member.projectId);
    roleSchema.parse(role);
    await ensureNotLastOwner(member.projectId, member.id, role);
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? "Papel inválido." : (e as Error).message };
  }
  await db.projectMember.update({ where: { id: memberId }, data: { role } });
  await audit({
    userId: user.id,
    projectId: member.projectId,
    action: "MEMBER_UPDATED",
    entityType: "MEMBER",
    entityId: memberId,
    details: { member: member.user.name, from: member.role, to: role },
  });
  revalidatePath(`/projects/${member.projectId}`, "layout");
  return { ok: true, message: "Papel atualizado." };
}

export async function removeMember(memberId: string): Promise<ActionResult> {
  const user = await requireUser();
  const member = await db.projectMember.findUniqueOrThrow({
    where: { id: memberId },
    include: { user: { select: { name: true } } },
  });
  try {
    await assertCanManage(user, member.projectId);
    await ensureNotLastOwner(member.projectId, member.id, null);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  await db.projectMember.delete({ where: { id: memberId } });
  await audit({
    userId: user.id,
    projectId: member.projectId,
    action: "MEMBER_REMOVED",
    entityType: "MEMBER",
    entityId: memberId,
    details: { member: member.user.name },
  });
  revalidatePath(`/projects/${member.projectId}`, "layout");
  return { ok: true, message: "Membro removido." };
}

async function ensureNotLastOwner(projectId: string, memberId: string, newRole: string | null) {
  if (newRole === "OWNER") return;
  const owners = await db.projectMember.findMany({ where: { projectId, role: "OWNER" }, select: { id: true } });
  if (owners.length === 1 && owners[0].id === memberId) {
    throw new ForbiddenError("O projeto precisa ter ao menos um responsável.");
  }
}

export async function toggleFavorite(projectId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!(await getProjectAccess(user, projectId)).canView) return { ok: false, error: "Projeto não encontrado." };
  const key = { userId_projectId: { userId: user.id, projectId } };
  const existing = await db.favorite.findUnique({ where: key });
  if (existing) await db.favorite.delete({ where: key });
  else await db.favorite.create({ data: { userId: user.id, projectId } });
  revalidatePath("/", "layout");
  return { ok: true };
}
