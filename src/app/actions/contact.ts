"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { sendMail } from "@/lib/mail";
import { checkRateLimit, registerHit } from "@/lib/rate-limit";

const schema = z.object({
  name: z.string().trim().min(3, "Informe seu nome.").max(120),
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
  company: z.string().trim().max(120).optional(),
  message: z.string().trim().min(10, "Escreva um pouco mais na mensagem.").max(3000),
  // Campo escondido: pessoas não veem; robôs costumam preencher.
  website: z.string().optional(),
});

export type ContactState =
  | { sent: true }
  | { sent: false; error: string; values: { name: string; email: string; company: string; message: string } }
  | null;

/**
 * Formulário de contato do site. O destino fica só no servidor (CONTACT_EMAIL):
 * o visitante nunca vê o endereço.
 */
export async function sendContactMessage(_prev: ContactState, formData: FormData): Promise<ContactState> {
  const field = (k: string) => String(formData.get(k) ?? "");
  const values = { name: field("name"), email: field("email"), company: field("company"), message: field("message") };
  const fail = (error: string): ContactState => ({ sent: false, error, values });

  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { name, email, company, message, website } = parsed.data;
  if (website) return { sent: true };

  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
  const key = `contact:${ip}`;
  if (!checkRateLimit(key, 5).allowed) return fail("Você já enviou várias mensagens. Tente de novo mais tarde.");

  const unavailable = "Não foi possível enviar agora. Tente de novo em alguns minutos.";
  const to = process.env.CONTACT_EMAIL;
  if (!to) {
    console.error("[contato] CONTACT_EMAIL não configurado.");
    return fail(unavailable);
  }
  const result = await sendMail({
    to,
    replyTo: email,
    subject: `Contato pelo site: ${name.replace(/\s+/g, " ")}`,
    eyebrow: "Contato pelo site",
    title: `${name} quer falar com você`,
    paragraphs: message.split(/\n+/),
    details: [
      { label: "Nome", value: name },
      { label: "E-mail", value: email },
      ...(company ? [{ label: "Empresa", value: company }] : []),
    ],
    footer: "Enviado pelo formulário de contato da Docvia. Responda este e-mail para falar direto com a pessoa.",
  });
  if (result.status !== "ENVIADO") {
    console.error(`[contato] e-mail não enviado: ${result.error ?? result.status}`);
    return fail(unavailable);
  }
  registerHit(key, 60 * 60 * 1000);
  return { sent: true };
}
