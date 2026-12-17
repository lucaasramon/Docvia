import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "./db";
import { appUrl, sendMail } from "./mail";
import { hashPassword } from "./auth";

/**
 * "Esqueci minha senha": link de uso único, válido por 1 hora.
 * O banco guarda só o hash do token, e o link não aparece no registro de e-mails.
 */
export const RESET_VALID_MINUTES = 60;

const sha256 = (token: string) => createHash("sha256").update(token).digest("hex");

/** Envia o link se o e-mail for de um usuário ativo. Não informa a quem chama se a conta existe. */
export async function sendPasswordReset(email: string) {
  const user = await db.user.findUnique({ where: { email }, select: { id: true, name: true, email: true, active: true } });
  if (!user?.active) return;

  // Em produção o endereço vem só de APP_URL: montar o link com o cabeçalho da requisição
  // permitiria a um atacante fazer o e-mail apontar para o site dele.
  if (process.env.NODE_ENV === "production" && !process.env.APP_URL) {
    console.error("[senha] APP_URL não configurada: o e-mail de redefinição não foi enviado.");
    return;
  }

  const token = randomBytes(32).toString("base64url");
  await db.$transaction([
    db.passwordReset.deleteMany({ where: { userId: user.id } }),
    db.passwordReset.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + RESET_VALID_MINUTES * 60_000) } }),
  ]);
  const url = `${await appUrl()}/redefinir-senha/${token}`;
  const result = await sendMail({
    to: user.email,
    subject: "Redefinir sua senha da Docvia",
    eyebrow: "Acesso à conta",
    title: "Redefinir sua senha",
    paragraphs: [
      `Olá, ${user.name.split(" ")[0]}.`,
      `Recebemos um pedido para criar uma nova senha para a sua conta. O link abaixo vale por ${RESET_VALID_MINUTES} minutos e só pode ser usado uma vez.`,
      "Se não foi você, ignore este e-mail: a senha atual continua valendo.",
    ],
    button: { label: "Criar nova senha", url },
    secretLink: true,
  });
  // Só em desenvolvimento: sem envio de e-mail, o link aparece no terminal.
  if (result.status !== "ENVIADO" && process.env.NODE_ENV !== "production") console.log(`[senha] e-mail não enviado. Link: ${url}`);
}

export async function findValidReset(token: string) {
  const reset = await db.passwordReset.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: { select: { id: true, email: true, active: true } } },
  });
  return reset && !reset.usedAt && reset.expiresAt > new Date() && reset.user.active ? reset : null;
}

/** Troca a senha e invalida o link. Devolve o e-mail da conta, ou null se o link não vale mais. */
export async function resetPassword(token: string, password: string) {
  const reset = await findValidReset(token);
  if (!reset) return null;
  const passwordHash = await hashPassword(password);
  return db.$transaction(async (tx) => {
    // Condição no update: dois envios ao mesmo tempo não usam o link duas vezes.
    const used = await tx.passwordReset.updateMany({ where: { id: reset.id, usedAt: null }, data: { usedAt: new Date() } });
    if (!used.count) return null;
    await tx.user.update({ where: { id: reset.userId }, data: { passwordHash, passwordChangedAt: new Date() } });
    return reset.user.email;
  });
}
