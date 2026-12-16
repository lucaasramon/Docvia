/**
 * Modelo único dos e-mails do sistema. Tabelas e estilos inline, para funcionar no Gmail, Outlook e celulares.
 * Todo texto recebido é escapado aqui: quem chama não precisa (nem deve) montar HTML.
 */
export type EmailContent = {
  title: string;
  paragraphs: string[];
  /** Linha pequena acima do título (ex.: "Assinatura pendente"). */
  eyebrow?: string;
  /** Cor da faixa e da linha acima do título. */
  tone?: "info" | "success" | "danger";
  /** Ficha com os dados do assunto (ex.: documento, versão). */
  details?: { label: string; value: string }[];
  /** Mensagem escrita por uma pessoa, em destaque. */
  quote?: { text: string; author: string };
  button?: { label: string; url: string };
  footer?: string;
};

const TONES = {
  info: { accent: "#005ca9", soft: "#eef5fc" },
  success: { accent: "#047857", soft: "#ecfdf5" },
  danger: { accent: "#be123c", soft: "#fff1f2" },
};

const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const SERIF = "Georgia,'Times New Roman',serif";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function emailLayout(c: EmailContent) {
  const tone = TONES[c.tone ?? "info"];
  const table = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';

  const paragraphs = c.paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#334155">${escape(p)}</p>`).join("");

  const quote = c.quote
    ? `<table ${table} style="margin:4px 0 20px"><tr><td style="border-left:3px solid ${tone.accent};padding:2px 0 2px 16px">
        <p style="margin:0 0 4px;font-family:${SERIF};font-style:italic;font-size:16px;line-height:1.55;color:#0f172a">&ldquo;${escape(c.quote.text)}&rdquo;</p>
        <p style="margin:0;font-size:12px;color:#64748b">${escape(c.quote.author)}</p>
      </td></tr></table>`
    : "";

  const details = c.details?.length
    ? `<table ${table} style="margin:6px 0 20px;background:${tone.soft};border-radius:10px"><tr><td style="padding:6px 18px">
        <table ${table}>${c.details
          .map(
            (d, i) => `<tr>
          <td valign="top" style="padding:10px 12px 10px 0;width:96px;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#64748b;${i ? "border-top:1px solid #ffffff" : ""}">${escape(d.label)}</td>
          <td valign="top" style="padding:10px 0;font-size:14px;font-weight:600;color:#0f172a;word-break:break-word;${i ? "border-top:1px solid #ffffff" : ""}">${escape(d.value)}</td>
        </tr>`,
          )
          .join("")}</table>
      </td></tr></table>`
    : "";

  const button = c.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 18px"><tr>
        <td bgcolor="${tone.accent}" style="border-radius:999px">
          <a href="${escape(c.button.url)}" style="display:inline-block;padding:14px 30px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px">${escape(c.button.label)} &rarr;</a>
        </td>
      </tr></table>
      <p style="margin:0;font-size:12px;line-height:1.6;color:#94a3b8">Se o botão não funcionar, copie e cole no navegador:<br><a href="${escape(c.button.url)}" style="color:${tone.accent};word-break:break-all">${escape(c.button.url)}</a></p>`
    : "";

  return `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(c.title)}</title></head>
<body style="margin:0;padding:0;background:#eef1f6;font-family:${SANS}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escape(c.paragraphs.find((p) => !p.startsWith("Olá")) ?? c.title)}</div>
<table ${table} style="background:#eef1f6"><tr><td align="center" style="padding:32px 12px">
  <table ${table} style="max-width:560px">
    <tr><td bgcolor="#06101f" style="border-radius:16px 16px 0 0;padding:24px 32px">
      <span style="font-family:${SANS};font-size:22px;font-weight:800;letter-spacing:-0.03em;color:#ffffff">Docvia</span>
      <span style="display:block;margin-top:2px;font-family:${SERIF};font-style:italic;font-size:13px;color:#bae6fd">todo documento tem uma história</span>
    </td></tr>
    <tr><td style="height:4px;line-height:4px;font-size:0;background:${tone.accent}">&nbsp;</td></tr>
    <tr><td bgcolor="#ffffff" style="padding:32px">
      ${c.eyebrow ? `<p style="margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${tone.accent}">${escape(c.eyebrow)}</p>` : ""}
      <h1 style="margin:0 0 18px;font-family:${SERIF};font-weight:400;font-size:26px;line-height:1.25;color:#0f172a">${escape(c.title)}</h1>
      ${paragraphs}${quote}${details}${button}
    </td></tr>
    <tr><td bgcolor="#f8fafc" style="border-radius:0 0 16px 16px;border-top:1px solid #e2e8f0;padding:18px 32px;font-size:12px;line-height:1.6;color:#64748b">${escape(c.footer ?? "E-mail automático da Docvia. Não responda esta mensagem.")}</td></tr>
  </table>
</td></tr></table>
</body>
</html>`;
}

/** Versão em texto puro do mesmo conteúdo (melhora a entrega e atende quem não lê HTML). */
export function emailText(c: EmailContent) {
  return [
    c.title,
    ...c.paragraphs,
    c.quote ? `"${c.quote.text}" (${c.quote.author})` : null,
    c.details?.map((d) => `${d.label}: ${d.value}`).join("\n"),
    c.button ? `${c.button.label}: ${c.button.url}` : null,
    c.footer ?? "E-mail automático da Docvia. Não responda esta mensagem.",
  ]
    .filter(Boolean)
    .join("\n\n");
}
