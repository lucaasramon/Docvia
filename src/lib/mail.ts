import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { headers } from "next/headers";
import { db } from "./db";

/**
 * Envio de e-mails por SMTP (variáveis SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM).
 * Sem SMTP configurado (desenvolvimento), o e-mail não sai: fica registrado em EmailLog
 * e aparece em Administração → E-mails, e os links também podem ser copiados na tela.
 */
export function isMailConfigured() {
  return !!process.env.SMTP_HOST;
}

let transporter: Transporter | null = null;
function getTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT ?? 587);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return transporter;
}

export type MailResult = { status: "ENVIADO" | "NAO_CONFIGURADO" | "FALHOU"; error?: string };

export async function sendMail(params: { to: string; subject: string; html: string; text?: string; organizationId?: string }): Promise<MailResult> {
  let result: MailResult;
  if (!isMailConfigured()) {
    result = { status: "NAO_CONFIGURADO" };
  } else {
    try {
      await getTransporter().sendMail({
        from: process.env.MAIL_FROM ?? "Docvia <no-reply@docvia.com>",
        to: params.to,
        subject: params.subject,
        html: params.html,
        text: params.text,
      });
      result = { status: "ENVIADO" };
    } catch (e) {
      result = { status: "FALHOU", error: (e as Error).message.slice(0, 500) };
    }
  }
  await db.emailLog.create({ data: { organizationId: params.organizationId ?? null, to: params.to, subject: params.subject, html: params.html, status: result.status, error: result.error ?? null } });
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

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Layout simples e compatível com clientes de e-mail (tabelas e estilos inline). */
export function emailLayout(params: { title: string; paragraphs: string[]; button?: { label: string; url: string }; footer?: string }) {
  const body = params.paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#334155">${escape(p)}</p>`).join("");
  const button = params.button
    ? `<p style="margin:22px 0"><a href="${escape(params.button.url)}" style="display:inline-block;background:#005ca9;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:8px">${escape(params.button.label)}</a></p>
       <p style="margin:0 0 14px;font-size:12px;color:#64748b">Se o botão não funcionar, copie e cole no navegador:<br><span style="color:#005ca9;word-break:break-all">${escape(params.button.url)}</span></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0">
<tr><td style="padding:18px 28px;border-bottom:1px solid #e2e8f0">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="font-weight:800;font-size:14px;line-height:0.95;color:#192a6b;text-align:right;letter-spacing:-0.02em">Docvia</td>
    <td style="padding:0 10px"><div style="width:1px;height:26px;background:#cbd5e1"></div></td>
    <td style="font-weight:600;font-size:15px;color:#005ca9">Docs</td>
  </tr></table>
</td></tr>
<tr><td style="padding:28px">
  <h1 style="margin:0 0 16px;font-size:20px;color:#0f172a">${escape(params.title)}</h1>
  ${body}${button}
</td></tr>
<tr><td style="padding:16px 28px;background:#f8fafc;font-size:12px;color:#94a3b8">${escape(params.footer ?? "E-mail automático do Docvia. Não responda esta mensagem.")}</td></tr>
</table></td></tr></table></body></html>`;
}
