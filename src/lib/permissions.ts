import "server-only";
import { db } from "./db";
import type { CurrentUser } from "./auth";
import type { ProjectRole } from "./constants";

export type ProjectAccess = {
  role: ProjectRole | null; // null = não é membro
  canView: boolean;
  canEdit: boolean; // criar/editar documentos, publicar versões (sempre false em projeto arquivado)
  canManage: boolean; // editar projeto, gerenciar membros, aprovar/obsoletar
};

/**
 * Regras de acesso:
 * - Tudo é isolado por organização: quem é de outra organização não vê nada.
 * - Administradores da organização podem tudo dentro dela.
 * - Qualquer colaborador autenticado pode VISUALIZAR os projetos (é um canal interno),
 *   mas só membros EDITOR/OWNER podem alterar; apenas OWNER gerencia o projeto.
 * - Projeto arquivado é somente leitura para todos (inclusive admin). O responsável
 *   continua com canManage para poder reativá-lo.
 */
export async function getProjectAccess(user: CurrentUser, projectId: string): Promise<ProjectAccess> {
  const [project, member] = await Promise.all([
    db.project.findUnique({ where: { id: projectId }, select: { status: true, organizationId: true } }),
    user.role === "ADMIN"
      ? null
      : db.projectMember.findUnique({ where: { projectId_userId: { projectId, userId: user.id } }, select: { role: true } }),
  ]);
  // Projeto de outra organização (ou inexistente): nenhum acesso, nem para administrador.
  if (!project || project.organizationId !== user.organizationId) {
    return { role: null, canView: false, canEdit: false, canManage: false };
  }
  const writable = project.status === "ATIVO";
  if (user.role === "ADMIN") {
    return { role: "OWNER", canView: true, canEdit: writable, canManage: true };
  }
  const role = (member?.role ?? null) as ProjectRole | null;
  return {
    role,
    canView: true,
    canEdit: writable && (role === "OWNER" || role === "EDITOR"),
    canManage: role === "OWNER",
  };
}

export class ForbiddenError extends Error {
  constructor(message = "Você não tem permissão para esta ação.") {
    super(message);
  }
}

export async function assertCanEdit(user: CurrentUser, projectId: string) {
  const access = await getProjectAccess(user, projectId);
  if (!access.canEdit) throw new ForbiddenError("Você não tem permissão para alterar este projeto (ou ele está arquivado).");
  return access;
}

export async function assertCanManage(user: CurrentUser, projectId: string) {
  const access = await getProjectAccess(user, projectId);
  if (!access.canManage) throw new ForbiddenError();
  return access;
}
