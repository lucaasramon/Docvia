import "server-only";
import { headers } from "next/headers";
import { db } from "./db";
import { emailLayout, emailText, type EmailContent } from "./email-template";

/**
 * Envio de e-mails pelo Resend (variáveis RESEND_API_KEY e EMAIL_FROM).
 * Sem a chave, o e-mail não sai: fica registrado em EmailLog e aparece em
 * Administração → E-mails, e os links também podem ser copiados na tela.
 */
export function isMailConfigured() {
  return !!process.env.RESEND_API_KEY;
}

// Remetente de testes do Resend: só entrega para o e-mail da própria conta. Para os demais, verifique um domínio e defina EMAIL_FROM.
const DEFAULT_FROM = "Docvia <onboarding@resend.dev>";

export type MailResult = { status: "ENVIADO" | "NAO_CONFIGURADO" | "FALHOU"; error?: string };

async function sendWithResend(message: { to: string; subject: string; html: string; text: string; reply_to?: string }): Promise<MailResult> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: process.env.EMAIL_FROM || DEFAULT_FROM, ...message }),
        signal: AbortSignal.timeout(15_000),
      });
      if (response.ok) return { status: "ENVIADO" };
      // Limite de envios por segundo (vários assinantes na mesma etapa): espera e tenta de novo.
      if (response.status === 429 && attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
        continue;
      }
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      return { status: "FALHOU", error: `Resend (${response.status}): ${body?.message ?? response.statusText}`.slice(0, 500) };
    } catch (e) {
      return { status: "FALHOU", error: (e as Error).message.slice(0, 500) };
    }
  }
}

export async function sendMail({
  to,
  subject,
  organizationId,
  secretLink,
  replyTo,
  ...content
}: EmailContent & { to: string; subject: string; organizationId?: string; /** O link dá acesso à conta: não vai para o registro. */ secretLink?: boolean; /** Para onde vai a resposta. */ replyTo?: string }): Promise<MailResult> {
  const html = emailLayout(content);
  const result: MailResult = isMailConfigured() ? await sendWithResend({ to, subject, html, text: emailText(content), reply_to: replyTo }) : { status: "NAO_CONFIGURADO" };
  const logged = secretLink && content.button ? emailLayout({ ...content, button: { ...content.button, url: "#link-nao-registrado" } }) : html;
  await db.emailLog.create({ data: { organizationId: organizationId ?? null, to, subject, html: logged, status: result.status, error: result.error ?? null } });
  return result;
}

/** Endereço público do sistema, para links em e-mails (APP_URL ou o endereço da requisição atual). */
export async function appUrl() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, "");
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    if (host) return `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
  } catch {
    // fora de uma requisição
  }
  return "http://localhost:3000";
}
