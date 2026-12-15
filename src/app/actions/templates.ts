"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { getProjectAccess } from "@/lib/permissions";
import { getLatestVersion } from "@/lib/documents";
import { canDeleteTemplate } from "@/lib/template-library";
import type { ActionResult } from "./types";

const saveSchema = z.object({
  documentId: z.string().min(1),
  name: z.string().trim().min(3, "Dê um nome ao modelo (mínimo 3 letras).").max(120),
  description: z.string().trim().max(500).optional(),
  scope: z.enum(["project", "global"]),
});

/** Salva o conteúdo atual de um documento como modelo, para o projeto ou para toda a organização. */
export async function saveAsTemplate(input: z.infer<typeof saveSchema>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { documentId, name, description, scope } = parsed.data;
  const doc = await db.document.findFirst({ where: { id: documentId, deletedAt: null, project: { organizationId: user.organizationId } } });
  if (!doc) return { ok: false, error: "Documento não encontrado." };
  if (doc.kind !== "EDITOR") return { ok: false, error: "Só documentos escritos no sistema viram modelo." };
  const access = await getProjectAccess(user, doc.projectId);
  if (!access.canEdit) return { ok: false, error: "Só editores e responsáveis do projeto criam modelos." };
  if (scope === "global" && !access.canManage) return { ok: false, error: "Só responsáveis pelo projeto criam modelos para toda a organização." };
  const latest = await getLatestVersion(documentId);
  if (!latest?.contentHtml) return { ok: false, error: "O documento está vazio." };

  const template = await db.documentTemplate.create({
    data: {
      organizationId: user.organizationId,
      name,
      description: description || null,
      category: doc.category,
      contentHtml: latest.contentHtml,
      projectId: scope === "project" ? doc.projectId : null,
      createdById: user.id,
    },
  });
  await audit({
    userId: user.id,
    projectId: doc.projectId,
    action: "TEMPLATE_CREATED",
    entityType: "DOCUMENT",
    entityId: doc.id,
    details: { title: doc.title, template: name, scope: scope === "global" ? "toda a organização" : "este projeto", templateId: template.id },
  });
  revalidatePath("/templates");
  revalidatePath(`/projects/${doc.projectId}`);
  return { ok: true, message: `Modelo “${name}” criado. Ele já aparece em “Novo documento”.` };
}

export async function deleteTemplate(templateId: string): Promise<ActionResult> {
  const user = await requireUser();
  const t = await db.documentTemplate.findFirst({ where: { id: templateId, organizationId: user.organizationId, deletedAt: null } });
  if (!t) return { ok: false, error: "Modelo não encontrado." };
  const managed = new Set<string>();
  if (t.projectId && (await getProjectAccess(user, t.projectId)).canManage) managed.add(t.projectId);
  if (!canDeleteTemplate(t, user, managed)) return { ok: false, error: "Só quem criou o modelo ou o responsável pelo projeto pode excluí-lo." };
  await db.documentTemplate.update({ where: { id: t.id }, data: { deletedAt: new Date() } });
  await audit({ userId: user.id, projectId: t.projectId, action: "TEMPLATE_DELETED", entityType: "PROJECT", entityId: t.projectId ?? t.id, details: { template: t.name } });
  revalidatePath("/templates");
  return { ok: true, message: "Modelo excluído." };
}
