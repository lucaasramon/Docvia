// Planos de assinatura: limites e recursos de cada um.
// Este arquivo não usa APIs de servidor, então pode ser importado também por componentes de tela.
// `null` em um limite significa "sem limite".

export const PLAN_KEYS = ["ESSENCIAL", "PROFISSIONAL", "EMPRESARIAL"] as const;
export type PlanKey = (typeof PLAN_KEYS)[number];

export type PlanFeature = "approval" | "publicLinks" | "signatures" | "ai";

export type PlanLimits = {
  users: number | null;
  projects: number | null;
  storageBytes: number | null;
  signaturesPerMonth: number | null;
};

const GB = 1024 * 1024 * 1024;

export type PlanPrice = { monthly: number; yearly: number }; // em reais; o anual equivale a 10 meses

export const PLANS: Record<PlanKey, { label: string; price: PlanPrice | null; limits: PlanLimits; features: Record<PlanFeature, boolean> }> = {
  ESSENCIAL: {
    label: "Essencial",
    price: { monthly: 149, yearly: 1490 },
    limits: { users: 5, projects: 10, storageBytes: 5 * GB, signaturesPerMonth: 0 },
    features: { approval: false, publicLinks: false, signatures: false, ai: false },
  },
  PROFISSIONAL: {
    label: "Profissional",
    price: { monthly: 449, yearly: 4490 },
    limits: { users: 20, projects: null, storageBytes: 50 * GB, signaturesPerMonth: 50 },
    features: { approval: true, publicLinks: true, signatures: true, ai: true },
  },
  EMPRESARIAL: {
    label: "Empresarial",
    price: null, // sob consulta
    limits: { users: null, projects: null, storageBytes: null, signaturesPerMonth: null },
    features: { approval: true, publicLinks: true, signatures: true, ai: true },
  },
};

export function isPlanKey(value: string): value is PlanKey {
  return (PLAN_KEYS as readonly string[]).includes(value);
}

/** Plano mínimo que libera um recurso (para a mensagem "faça upgrade"). */
export const FEATURE_LABELS: Record<PlanFeature, { name: string; minPlan: PlanKey }> = {
  approval: { name: "o fluxo de revisão e aprovação", minPlan: "PROFISSIONAL" },
  publicLinks: { name: "os links públicos de compartilhamento", minPlan: "PROFISSIONAL" },
  signatures: { name: "a assinatura por e-mail", minPlan: "PROFISSIONAL" },
  ai: { name: "os recursos de IA", minPlan: "PROFISSIONAL" },
};

export function formatBytes(bytes: number) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1).replace(".", ",")} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1).replace(".", ",")} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}
