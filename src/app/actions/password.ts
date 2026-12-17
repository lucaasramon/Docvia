"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { destroySession } from "@/lib/auth";
import { resetPassword, sendPasswordReset } from "@/lib/password-reset";
import { checkRateLimit, clearHits, registerHit } from "@/lib/rate-limit";

const HOUR = 60 * 60 * 1000;

export type ForgotState = { sent: true } | { sent: false; error: string } | null;

export async function requestPasswordReset(_prev: ForgotState, formData: FormData): Promise<ForgotState> {
  const parsed = z.string().trim().toLowerCase().email().safeParse(formData.get("email"));
  if (!parsed.success) return { sent: false, error: "Informe um e-mail válido." };

  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
  if (!checkRateLimit(`reset-ip:${ip}`, 10).allowed) return { sent: false, error: "Muitos pedidos. Tente de novo mais tarde." };
  registerHit(`reset-ip:${ip}`, HOUR);

  // No máximo 3 e-mails por hora para a mesma conta. A resposta é sempre igual.
  const key = `reset:${parsed.data}`;
  if (checkRateLimit(key, 3).allowed) {
    registerHit(key, HOUR);
    // Depois da resposta: o tempo de espera não revela se a conta existe.
    after(() => sendPasswordReset(parsed.data));
  }
  return { sent: true };
}

export type ResetState = { error: string } | null;

export async function saveNewPassword(token: string, _prev: ResetState, formData: FormData): Promise<ResetState> {
  const parsed = z
    .object({ password: z.string().min(8, "A senha precisa ter ao menos 8 caracteres.").max(200), confirm: z.string() })
    .refine((d) => d.password === d.confirm, { message: "A confirmação não confere." })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const email = await resetPassword(token, parsed.data.password);
  if (!email) return { error: "Este link venceu ou já foi usado. Peça um novo." };
  clearHits(`login:${email}`);
  await destroySession();
  redirect("/login?senha=alterada");
}
