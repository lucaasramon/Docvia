import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { canDeleteTemplate, listTemplates } from "@/lib/template-library";
import { PageHeader } from "@/components/ui/page-header";
import { TemplateGallery } from "@/components/template-gallery";

export const metadata: Metadata = { title: "Modelos" };

export default async function TemplatesPage() {
  const user = await requireUser();
  const memberships = await db.projectMember.findMany({
    where: { userId: user.id, project: { status: "ATIVO" } },
    select: { role: true, project: { select: { id: true, name: true } } },
  });
  // Administradores usam modelos e criam documentos em qualquer projeto ativo.
  const projects =
    user.role === "ADMIN"
      ? await db.project.findMany({ where: { organizationId: user.organizationId, status: "ATIVO" }, select: { id: true, name: true }, orderBy: { name: "asc" } })
      : memberships.filter((m) => m.role !== "VIEWER").map((m) => m.project);
  const managed = new Set(memberships.filter((m) => m.role === "OWNER").map((m) => m.project.id));
  const templates = await listTemplates(user.organizationId, user.role === "ADMIN" ? projects.map((p) => p.id) : memberships.map((m) => m.project.id));

  return (
    <>
      <PageHeader title="Modelos" description="Pontos de partida para novos documentos: os padrões do sistema e os criados pela equipe." />
      <TemplateGallery
        templates={templates.map((t) => ({ ...t, canDelete: t.origin !== "SISTEMA" && canDeleteTemplate(t, user, managed) }))}
        projects={projects}
      />
    </>
  );
}
