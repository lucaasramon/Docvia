import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { getBillingState } from "./billing";
import { SESSION_COOKIE, SESSION_DURATION_MS, decryptSession, encryptSession } from "./session";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string | null;
  organizationId: string;
};

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function createSession(user: { id: string; role: string }) {
  const token = await encryptSession({ userId: user.id, role: user.role });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(Date.now() + SESSION_DURATION_MS),
  });
}

export async function destroySession() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

/** Usuário da sessão e se a organização dele está bloqueada por falta de pagamento. Memoizado por requisição. */
export const getSessionUser = cache(async (): Promise<{ user: CurrentUser; locked: boolean } | null> => {
  const store = await cookies();
  const session = await decryptSession(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const user = await db.user.findUnique({
    where: { id: session.userId },
    select: { id: true, name: true, email: true, role: true, department: true, active: true, organizationId: true, passwordChangedAt: true },
  });
  if (!user || !user.active) return null;
  // Senha trocada depois que esta sessão foi criada (o horário do token é em segundos inteiros).
  if (user.passwordChangedAt && (session.issuedAt ?? 0) < Math.floor(user.passwordChangedAt.getTime() / 1000)) return null;
  const billing = await getBillingState(user.organizationId);
  return {
    user: { id: user.id, name: user.name, email: user.email, role: user.role, department: user.department, organizationId: user.organizationId },
    locked: billing.locked,
  };
});

/** Usuário logado (ou null). Organização bloqueada por falta de pagamento conta como sem acesso. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await getSessionUser();
  return session && !session.locked ? session.user : null;
}

export async function requireUser() {
  const session = await getSessionUser();
  if (!session) redirect("/api/auth/expired");
  if (session.locked) redirect("/assinatura-pendente");
  return session.user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/");
  return user;
}
