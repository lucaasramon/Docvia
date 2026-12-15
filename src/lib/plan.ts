import "server-only";
import { cache } from "react";
import { db } from "./db";
import { FEATURE_LABELS, PLANS, formatBytes, isPlanKey, type PlanFeature, type PlanKey } from "./plans";

/** Plano da organização (memoizado por requisição). Valor desconhecido cai no mais restrito. */
export const getOrgPlan = cache(async (organizationId: string): Promise<PlanKey> => {
  const org = await db.organization.findUnique({ where: { id: organizationId }, select: { plan: true } });
  return org && isPlanKey(org.plan) ? org.plan : "ESSENCIAL";
});

export async function hasFeature(organizationId: string, feature: PlanFeature) {
  return PLANS[await getOrgPlan(organizationId)].features[feature];
}

/** Mensagem de bloqueio quando o plano não inclui o recurso; `null` se estiver liberado. */
export async function featureBlock(organizationId: string, feature: PlanFeature): Promise<string | null> {
  const plan = await getOrgPlan(organizationId);
  if (PLANS[plan].features[feature]) return null;
  const info = FEATURE_LABELS[feature];
  return `O plano ${PLANS[plan].label} não inclui ${info.name}. Disponível a partir do plano ${PLANS[info.minPlan].label}.`;
}

function startOfMonth() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export type OrgUsage = {
  users: number;
  projects: number;
  storageBytes: number;
  signaturesThisMonth: number;
};

export async function getOrgUsage(organizationId: string): Promise<OrgUsage> {
  const [users, projects, versions, pending, signatures] = await Promise.all([
    db.user.count({ where: { organizationId, active: true } }),
    db.project.count({ where: { organizationId, status: "ATIVO" } }),
    db.documentVersion.aggregate({ _sum: { fileSize: true }, where: { document: { project: { organizationId } } } }),
    db.changeRequest.aggregate({ _sum: { fileSize: true }, where: { status: "PENDENTE", document: { project: { organizationId } } } }),
    db.signatureRequest.count({ where: { createdAt: { gte: startOfMonth() }, document: { project: { organizationId } } } }),
  ]);
  return {
    users,
    projects,
    storageBytes: (versions._sum.fileSize ?? 0) + (pending._sum.fileSize ?? 0),
    signaturesThisMonth: signatures,
  };
}

export type LimitKind = "users" | "projects" | "storage" | "signatures";

/**
 * Confere se dá para acrescentar `add` ao uso atual sem passar do limite do plano.
 * Devolve a mensagem de bloqueio, ou `null` se estiver dentro do limite.
 */
export async function limitBlock(organizationId: string, kind: LimitKind, add = 1): Promise<string | null> {
  const plan = await getOrgPlan(organizationId);
  const { label, limits } = PLANS[plan];
  const usage = await getOrgUsage(organizationId);
  const upgrade = plan === "EMPRESARIAL" ? "" : " Fale com a Docvia para mudar de plano.";

  switch (kind) {
    case "users":
      if (limits.users !== null && usage.users + add > limits.users) {
        return `O plano ${label} permite até ${limits.users} usuários ativos e você já usa ${usage.users}.${upgrade}`;
      }
      return null;
    case "projects":
      if (limits.projects !== null && usage.projects + add > limits.projects) {
        return `O plano ${label} permite até ${limits.projects} projetos ativos e você já usa ${usage.projects}. Arquive um projeto ou mude de plano.${upgrade ? "" : ""}`;
      }
      return null;
    case "storage":
      if (limits.storageBytes !== null && usage.storageBytes + add > limits.storageBytes) {
        return `O armazenamento do plano ${label} (${formatBytes(limits.storageBytes)}) acabou: você usa ${formatBytes(usage.storageBytes)}.${upgrade}`;
      }
      return null;
    case "signatures":
      if (limits.signaturesPerMonth !== null && usage.signaturesThisMonth + add > limits.signaturesPerMonth) {
        return `O plano ${label} permite ${limits.signaturesPerMonth} pedidos de assinatura por mês e este mês já foram ${usage.signaturesThisMonth}.${upgrade}`;
      }
      return null;
  }
}

/** Recursos liberados no plano da organização (para as telas decidirem o que mostrar). */
export async function getPlanFlags(organizationId: string) {
  const plan = await getOrgPlan(organizationId);
  const { features, label } = PLANS[plan];
  return { plan, label, ...features, aiConfigured: Boolean(process.env.GEMINI_API_KEY) && features.ai };
}
