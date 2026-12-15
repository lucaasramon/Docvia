import "server-only";
import { db } from "./db";
import { DOCUMENT_TEMPLATES } from "./templates";
import type { CurrentUser } from "./auth";

/** Modelo pronto para a galeria (fixo do sistema ou criado pela equipe). */
export type TemplateOption = {
  key: string; // "BLANK", "REQUISITOS"... ou "custom:<id>"
  label: string;
  description: string | null;
  category: string | null;
  origin: "SISTEMA" | "ORG" | "PROJETO";
  projectName: string | null;
  createdBy: string | null;
  createdById: string | null;
  projectId: string | null;
  createdAt: string | null;
  /** Títulos das seções, para a pré-visualização no cartão. */
  sections: string[];
  html: string;
};

/** Títulos (h1/h2/h3) do modelo, sem tags. */
export function sectionsOf(html: string) {
  return [...html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)]
    .map((m) => m[1].replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim())
    .filter(Boolean)
    .slice(0, 12);
}

// Categoria sugerida para cada modelo fixo (usada para pré-selecionar o modelo).
const BUILTIN_CATEGORY: Record<string, string | null> = { BLANK: null, REQUISITOS: "REQUISITOS", ARQUITETURA: "ARQUITETURA", ATA: "ATA", PROCESSO: "PROCESSO", TESTES: "TESTES", MANUAL: "MANUAL" };

export function builtinTemplates(): TemplateOption[] {
  return Object.entries(DOCUMENT_TEMPLATES).map(([key, t]) => ({
    key,
    label: t.label,
    description: key === "BLANK" ? "Comece do zero." : "Modelo padrão do Docvia.",
    category: BUILTIN_CATEGORY[key] ?? null,
    origin: "SISTEMA",
    projectName: null,
    createdBy: null,
    createdById: null,
    projectId: null,
    createdAt: null,
    sections: sectionsOf(t.html),
    html: t.html,
  }));
}

/**
 * Modelos que a pessoa pode usar: fixos + de toda a organização + dos projetos informados
 * (na criação de documento, só o projeto atual; na galeria, os projetos da pessoa).
 */
export async function listTemplates(organizationId: string, projectIds: string[]): Promise<TemplateOption[]> {
  const custom = await db.documentTemplate.findMany({
    where: { organizationId, deletedAt: null, OR: [{ projectId: null }, { projectId: { in: projectIds } }] },
    include: { createdBy: { select: { name: true } }, project: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });
  return [
    ...builtinTemplates(),
    ...custom.map((t) => ({
      key: `custom:${t.id}`,
      label: t.name,
      description: t.description,
      category: t.category,
      origin: (t.projectId ? "PROJETO" : "ORG") as TemplateOption["origin"],
      projectName: t.project?.name ?? null,
      createdBy: t.createdBy.name,
      createdById: t.createdById,
      projectId: t.projectId,
      createdAt: t.createdAt.toISOString(),
      sections: sectionsOf(t.contentHtml),
      html: t.contentHtml,
    })),
  ];
}

/** Modelos sem o HTML (para listas no navegador, mais leves). */
export async function listTemplateCards(organizationId: string, projectIds: string[]) {
  return (await listTemplates(organizationId, projectIds)).map((t) => ({ ...t, html: undefined }));
}

/** HTML do modelo escolhido na criação, conferindo se ele pode ser usado neste projeto. */
export async function templateHtml(key: string | undefined, projectId: string, organizationId: string) {
  if (!key || !key.startsWith("custom:")) return DOCUMENT_TEMPLATES[key ?? "BLANK"]?.html ?? "<p></p>";
  const t = await db.documentTemplate.findFirst({
    where: { id: key.slice(7), organizationId, deletedAt: null, OR: [{ projectId: null }, { projectId }] },
    select: { contentHtml: true },
  });
  return t?.contentHtml ?? "<p></p>";
}

/** Quem pode excluir: quem criou, administradores e responsáveis do projeto do modelo. */
export function canDeleteTemplate(t: { createdById: string | null; projectId: string | null }, user: CurrentUser, managedProjectIds: Set<string>) {
  if (user.role === "ADMIN" || t.createdById === user.id) return true;
  return !!t.projectId && managedProjectIds.has(t.projectId);
}
