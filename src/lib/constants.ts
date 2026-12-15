export const DOCUMENT_STATUS = {
  RASCUNHO: { label: "Rascunho", className: "bg-slate-100 text-slate-700 ring-slate-200" },
  EM_REVISAO: { label: "Em revisão", className: "bg-amber-50 text-amber-800 ring-amber-200" },
  APROVADO: { label: "Aprovado", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  OBSOLETO: { label: "Obsoleto", className: "bg-rose-50 text-rose-700 ring-rose-200" },
} as const;
export type DocumentStatus = keyof typeof DOCUMENT_STATUS;
export const DOCUMENT_STATUS_KEYS = Object.keys(DOCUMENT_STATUS) as DocumentStatus[];

export const DOCUMENT_CATEGORIES = {
  REQUISITOS: "Requisitos",
  ARQUITETURA: "Arquitetura",
  MANUAL: "Manual / Guia",
  PROCESSO: "Processo / POP",
  ATA: "Ata de reunião",
  CONTRATO: "Contrato / Proposta",
  TESTES: "Plano de testes",
  OUTRO: "Outro",
} as const;
export type DocumentCategory = keyof typeof DOCUMENT_CATEGORIES;

export const DOCUMENT_KINDS = {
  EDITOR: "Editável no sistema",
  ARQUIVO: "Arquivo (upload)",
} as const;
export type DocumentKind = keyof typeof DOCUMENT_KINDS;

export const PROJECT_ROLES = {
  OWNER: "Responsável",
  EDITOR: "Editor",
  VIEWER: "Leitor",
} as const;
export type ProjectRole = keyof typeof PROJECT_ROLES;

export const PROJECT_STATUS = {
  ATIVO: "Ativo",
  ARQUIVADO: "Arquivado",
} as const;

export const USER_ROLES = {
  ADMIN: "Administrador",
  MEMBER: "Colaborador",
} as const;
export type UserRole = keyof typeof USER_ROLES;

/** Tempo que o bloqueio de edição de um documento fica ativo sem renovação. */
export const LOCK_TIMEOUT_MS = 30 * 60 * 1000;

/** Tamanho máximo de upload (bytes). */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export const AUDIT_LABELS: Record<string, string> = {
  PROJECT_CREATED: "criou o projeto",
  PROJECT_UPDATED: "atualizou o projeto",
  PROJECT_ARCHIVED: "arquivou o projeto",
  PROJECT_UNARCHIVED: "reativou o projeto",
  MEMBER_ADDED: "adicionou um membro",
  MEMBER_UPDATED: "alterou o papel de um membro",
  MEMBER_REMOVED: "removeu um membro",
  DOCUMENT_CREATED: "criou o documento",
  DOCUMENT_UPDATED: "editou as informações do documento",
  DOCUMENT_STATUS_CHANGED: "alterou o status do documento",
  DOCUMENT_DELETED: "excluiu o documento",
  VERSION_CREATED: "publicou uma nova versão",
  VERSION_RESTORED: "restaurou uma versão anterior",
  COMMENT_CREATED: "comentou no documento",
  COMMENT_DELETED: "excluiu um comentário do documento",
  SHARE_LINK_CREATED: "criou um link público do documento",
  SHARE_LINK_REVOKED: "desativou um link público do documento",
  AI_REVIEW: "pediu uma revisão do documento à IA",
  AI_FILE_ANALYSIS: "analisou um arquivo com IA para atualizar o documento",
  MEETING_IMPORTED: "levou uma reunião para os documentos",
  CHANGE_REQUESTED: "enviou uma alteração para aprovação",
  CHANGE_APPROVED: "aprovou uma alteração do documento",
  CHANGE_REJECTED: "recusou uma alteração do documento",
  CHANGE_CANCELLED: "cancelou a própria proposta de alteração",
  SIGNATURE_REQUESTED: "enviou o documento para assinatura",
  SIGNATURE_SIGNED: "registrou uma assinatura/aprovação no documento",
  SIGNATURE_DECLINED: "registrou uma recusa de assinatura no documento",
  SIGNATURE_CANCELLED: "cancelou um pedido de assinatura",
  TEMPLATE_CREATED: "criou um modelo de documento",
  TEMPLATE_DELETED: "excluiu um modelo de documento",
  BPMN_REQUESTED: "pediu à IA o desenho BPMN do documento",
  BPMN_GENERATED: "recebeu o desenho BPMN gerado pela IA",
};
