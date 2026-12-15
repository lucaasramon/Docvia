"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, destroySession, verifyPassword } from "@/lib/auth";
import { checkRateLimit, clearHits, registerHit } from "@/lib/rate-limit";

const LOGIN_MAX_FAILURES = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
  password: z.string().min(1, "Informe a senha."),
  next: z.string().optional(),
});

export type LoginState = { error: string; email: string } | null;

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "");
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message, email };

  // Bloqueia força bruta: 5 tentativas erradas por e-mail a cada 15 minutos.
  const limitKey = `login:${parsed.data.email}`;
  const limit = checkRateLimit(limitKey, LOGIN_MAX_FAILURES);
  if (!limit.allowed) {
    const minutes = Math.ceil(limit.retryAfterMs / 60_000);
    return { error: `Muitas tentativas erradas. Tente de novo em ${minutes} minuto(s).`, email };
  }

  const user = await db.user.findUnique({ where: { email: parsed.data.email } });
  const valid = user && user.active && (await verifyPassword(parsed.data.password, user.passwordHash));
  if (!valid) {
    registerHit(limitKey, LOGIN_WINDOW_MS);
    return { error: "E-mail ou senha inválidos.", email };
  }
  clearHits(limitKey);

  await createSession(user);
  const next = parsed.data.next;
  redirect(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
