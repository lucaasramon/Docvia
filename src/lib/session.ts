// Sessão baseada em JWT assinado (HS256) guardado em cookie httpOnly.
// Este módulo não usa APIs de Node e pode ser importado pelo proxy.
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "docvia_session";
export const SESSION_DURATION_MS = 8 * 60 * 60 * 1000; // 8h (um expediente)

export type SessionPayload = { userId: string; role: string; issuedAt?: number };

function getKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET ausente ou muito curto (mínimo 32 caracteres).");
  }
  return new TextEncoder().encode(secret);
}

export async function encryptSession(payload: SessionPayload) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(new Date(Date.now() + SESSION_DURATION_MS))
    .sign(getKey());
}

export async function decryptSession(token?: string): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getKey(), { algorithms: ["HS256"] });
    if (typeof payload.userId !== "string") return null;
    return { userId: payload.userId, role: String(payload.role), issuedAt: payload.iat };
  } catch {
    return null;
  }
}
