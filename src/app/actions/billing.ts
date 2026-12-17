"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, getSessionUser, hashPassword } from "@/lib/auth";
import { LEGAL } from "@/lib/legal";
import { cancelSubscription, startCheckout, type Cycle, type PayablePlan } from "@/lib/billing";
import { MercadoPagoError } from "@/lib/mercadopago";
import { checkRateLimit, registerHit } from "@/lib/rate-limit";
import type { ActionResult } from "./types";

const planSchema = z.enum(["ESSENCIAL", "PROFISSIONAL"]);
const cycleSchema = z.enum(["MENSAL", "ANUAL"]);

/** E-mail da conta do Mercado Pago; em branco = o mesmo do cadastro. */
const payerEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.union([z.literal(""), z.string().email("E-mail do Mercado Pago inválido.")]))
  .optional();

const signUpSchema = z.object({
  company: z.string().trim().min(2, "Informe o nome da empresa.").max(120),
  name: z.string().trim().min(3, "Informe seu nome completo.").max(120),
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
  password: z.string().min(8, "A senha precisa ter ao menos 8 caracteres."),
  plan: planSchema,
  cycle: cycleSchema,
  terms: z.literal("on", { message: "É preciso aceitar os Termos de Uso e a Política de Privacidade." }),
});

export type SignUpState = { error: string; values: { company: string; name: string; email: string } } | null;

function friendlyError(e: unknown) {
  if (e instanceof MercadoPagoError) {
    if (/real or test users|different site|same user/i.test(e.message)) {
      return "O Mercado Pago recusou o e-mail do pagador. Informe o e-mail da conta do Mercado Pago que vai pagar (em testes, o de um usuário comprador de teste).";
    }
    return e.message;
  }
  return (e as Error).message || "Não foi possível iniciar o pagamento.";
}

/** Cria a empresa e o administrador e leva para o pagamento no Mercado Pago. */
export async function signUpAndCheckout(_prev: SignUpState, formData: FormData): Promise<SignUpState> {
  const values = {
    company: String(formData.get("company") ?? ""),
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
  };
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };

  // Cadastro é público: limita por endereço para conter abuso.
  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
  const key = `signup:${ip}`;
  // Em desenvolvimento não limita, para não travar os testes de cadastro.
  if (process.env.NODE_ENV === "production" && !checkRateLimit(key, 5).allowed) return { error: "Muitas tentativas. Tente de novo mais tarde.", values };
  registerHit(key, 60 * 60 * 1000);

  const { company, name, email, password, plan, cycle } = parsed.data;
  if (await db.user.findUnique({ where: { email } })) {
    return { error: "Já existe uma conta com este e-mail. Entre no sistema para gerenciar sua assinatura.", values };
  }

  const passwordHash = await hashPassword(password);
  const { org, admin } = await db.$transaction(async (tx) => {
    const org = await tx.organization.create({ data: { name: company, plan, billingMode: "ASSINATURA", termsAcceptedAt: new Date(), termsVersion: LEGAL.version } });
    const admin = await tx.user.create({ data: { organizationId: org.id, name, email, role: "ADMIN", passwordHash } });
    return { org, admin };
  });
  await createSession(admin);

  let url: string;
  try {
    url = await startCheckout({ organizationId: org.id, plan, cycle, payerEmail: email });
  } catch (e) {
    // A conta já existe: a pessoa tenta o pagamento de novo pela tela de assinatura pendente.
    redirect(`/assinatura-pendente?erro=${encodeURIComponent(friendlyError(e).slice(0, 300))}`);
  }
  redirect(url);
}

async function requireOrgAdmin() {
  const session = await getSessionUser();
  if (!session) throw new Error("Faça login para continuar.");
  if (session.user.role !== "ADMIN") throw new Error("Só administradores gerenciam a assinatura.");
  return session.user;
}

/** Leva (de novo) ao pagamento: usado na tela de assinatura pendente e na troca de plano. */
export async function goToCheckout(plan: string, cycle: string, payerEmail?: string): Promise<ActionResult> {
  let url: string;
  try {
    const admin = await requireOrgAdmin();
    const p = planSchema.parse(plan) as PayablePlan;
    const c = cycleSchema.parse(cycle) as Cycle;
    const typed = payerEmailSchema.safeParse(payerEmail);
    if (!typed.success) return { ok: false, error: "E-mail do Mercado Pago inválido." };
    const org = await db.organization.findUniqueOrThrow({ where: { id: admin.organizationId }, select: { billingMode: true } });
    if (org.billingMode !== "ASSINATURA") return { ok: false, error: "Esta organização não paga pelo sistema. Fale com a Docvia para mudar de plano." };
    // Sem um e-mail informado agora, usa o da última assinatura (ou o do administrador).
    const last = await db.subscription.findFirst({ where: { organizationId: admin.organizationId }, orderBy: { createdAt: "desc" }, select: { payerEmail: true } });
    const payer = typed.data || last?.payerEmail || admin.email;
    // Reaproveita um link ainda não pago do mesmo plano, ciclo e pagador.
    const reusable = await db.subscription.findFirst({
      where: { organizationId: admin.organizationId, status: "PENDENTE", plan: p, cycle: c, payerEmail: payer, checkoutUrl: { not: null } },
      orderBy: { createdAt: "desc" },
    });
    url = reusable?.checkoutUrl ?? (await startCheckout({ organizationId: admin.organizationId, plan: p, cycle: c, payerEmail: payer }));
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
  redirect(url);
}

export async function cancelMySubscription(): Promise<ActionResult> {
  try {
    const admin = await requireOrgAdmin();
    await cancelSubscription(admin.organizationId);
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Assinatura cancelada. O acesso fica bloqueado até uma nova assinatura." };
}
