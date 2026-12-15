import "server-only";
import path from "node:path";
import { isIP } from "node:net";
import { JSDOM } from "jsdom";
import pdfmake from "pdfmake";
import htmlToPdfmake from "html-to-pdfmake";
import HTMLtoDOCX from "@turbodocx/html-to-docx";
import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";

export const EXPORT_FORMATS = ["pdf", "docx"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export type ExportMeta = {
  title: string;
  /** Linha de identificação: projeto · código · versão · data · autor */
  subtitle: string;
  author: string;
};

const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const IMAGE_TIMEOUT_MS = 5000;
const IMAGE_TYPES = ["image/png", "image/jpeg"];

/** Bloqueia endereços internos para o servidor não virar proxy da rede corporativa (SSRF). */
function isPublicHttpsUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return false;
  if (!host.includes(".") && !isIP(host)) return false; // nomes de máquina da intranet
  if (isIP(host) === 4) {
    const [a, b] = host.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return false;
  }
  if (isIP(host) === 6) return false;
  return true;
}

/** Largura útil da página em px (A4 com ~2 cm de margem), usada para limitar imagens. */
const MAX_IMAGE_WIDTH_PX = 640;

/** Lê largura/altura do cabeçalho de um PNG ou JPEG. */
function imageSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) return null;
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      i += 2 + len;
    }
  }
  return null;
}

async function loadImage(src: string): Promise<{ dataUrl: string; width: number; height: number } | null> {
  let type: string;
  let buf: Buffer;
  if (src.startsWith("data:")) {
    const m = /^data:(image\/(?:png|jpeg));base64,(.+)$/.exec(src);
    if (!m) return null;
    type = m[1];
    buf = Buffer.from(m[2], "base64");
  } else {
    if (!isPublicHttpsUrl(src)) return null;
    try {
      const res = await fetch(src, { signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS), redirect: "error" });
      type = res.headers.get("content-type")?.split(";")[0].trim() ?? "";
      if (!res.ok || !IMAGE_TYPES.includes(type)) return null;
      if (Number(res.headers.get("content-length") ?? 0) > IMAGE_MAX_BYTES) return null;
      buf = Buffer.from(await res.arrayBuffer());
    } catch {
      return null;
    }
  }
  if (buf.length > IMAGE_MAX_BYTES) return null;
  const size = imageSize(buf);
  if (!size || !size.width || !size.height) return null;
  return { dataUrl: `data:${type};base64,${buf.toString("base64")}`, ...size };
}

/**
 * Baixa as imagens do documento (só PNG/JPEG públicos via https) e as embute como data URL.
 * Imagens que não puderem ser carregadas viram o texto alternativo entre colchetes.
 */
async function inlineImages(html: string, window: JSDOM["window"]) {
  const container = window.document.createElement("div");
  container.innerHTML = html;
  const imgs = Array.from(container.querySelectorAll("img"));
  await Promise.all(
    imgs.map(async (img) => {
      const image = await loadImage(img.getAttribute("src") ?? "");
      if (image) {
        // Mantém o tamanho natural (ou o definido no editor), sem passar da largura da página.
        const requested = Number(img.getAttribute("width")) || image.width;
        const width = Math.min(requested, MAX_IMAGE_WIDTH_PX);
        img.setAttribute("src", image.dataUrl);
        img.setAttribute("width", String(Math.round(width)));
        img.setAttribute("height", String(Math.round((width * image.height) / image.width)));
      } else {
        const alt = img.getAttribute("alt")?.trim();
        img.replaceWith(window.document.createTextNode(alt ? `[imagem: ${alt}]` : "[imagem]"));
      }
    }),
  );
  // Tiptap guarda larguras mínimas de colunas que não fazem sentido fora do navegador.
  container.querySelectorAll("colgroup").forEach((el) => el.remove());
  // O editor põe cada item de lista dentro de um <p>; sem isso a lista fica espaçada demais.
  container.querySelectorAll("li > p:only-of-type").forEach((p) => p.replaceWith(...Array.from(p.childNodes)));
  return container.innerHTML;
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// ---------------------------------------------------------------- PDF

const FONT_DIR = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "node_modules", "pdfmake", "fonts", "Roboto");
pdfmake.addFonts({
  Roboto: {
    normal: path.join(FONT_DIR, "Roboto-Regular.ttf"),
    bold: path.join(FONT_DIR, "Roboto-Medium.ttf"),
    italics: path.join(FONT_DIR, "Roboto-Italic.ttf"),
    bolditalics: path.join(FONT_DIR, "Roboto-MediumItalic.ttf"),
  },
});
// Imagens já chegam embutidas; o gerador não acessa rede nem arquivos além das fontes.
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy((p) => path.resolve(p).startsWith(FONT_DIR));

const PAGE_CONTENT_WIDTH = 595.28 - 2 * 56; // A4 menos as margens laterais
const PAGE_CONTENT_HEIGHT = 841.89 - 2 * 64;

/** Converte o tamanho das imagens de px para pt e garante que caibam na página. */
function fitImages(node: unknown): void {
  if (Array.isArray(node)) return node.forEach(fitImages);
  if (!node || typeof node !== "object") return;
  const obj = node as Record<string, unknown>;
  if (typeof obj.image === "string") {
    const w = Number(obj.width) * 0.75 || PAGE_CONTENT_WIDTH;
    const h = Number(obj.height) * 0.75 || PAGE_CONTENT_HEIGHT;
    delete obj.width;
    delete obj.height;
    obj.fit = [Math.min(w, PAGE_CONTENT_WIDTH), Math.min(h, PAGE_CONTENT_HEIGHT)];
  }
  // Tabelas ocupam a largura toda, com colunas iguais (como no editor).
  const table = obj.table as { body?: unknown[][]; widths?: unknown } | undefined;
  if (table && Array.isArray(table.body) && table.body.length > 0) {
    const cols = table.body[0].reduce<number>((n, cell) => n + (Number((cell as { colSpan?: number })?.colSpan) || 1), 0);
    table.widths = Array(cols).fill("*");
  }
  for (const value of Object.values(obj)) if (value && typeof value === "object") fitImages(value);
}

export async function renderPdf(html: string, meta: ExportMeta): Promise<Buffer> {
  const { window } = new JSDOM("");
  try {
    const prepared = await inlineImages(html, window);
    const content = htmlToPdfmake(prepared, {
      window,
      tableAutoSize: true,
      defaultStyles: {
        h1: { fontSize: 20, bold: true, marginTop: 12, marginBottom: 6 },
        h2: { fontSize: 15, bold: true, marginTop: 12, marginBottom: 4 },
        h3: { fontSize: 13, bold: true, marginTop: 8, marginBottom: 4 },
        h4: { fontSize: 11, bold: true, marginTop: 6, marginBottom: 2 },
        p: { marginTop: 3, marginBottom: 3 },
        li: { marginBottom: 1 },
        ul: { marginTop: 2, marginBottom: 4 },
        ol: { marginTop: 2, marginBottom: 4 },
        a: { color: "#1d4ed8", decoration: "underline" },
        th: { bold: true, fillColor: "#eef2f7" },
        blockquote: { italics: true, color: "#475569", marginLeft: 12 },
        pre: { font: "Roboto", fontSize: 9, background: "#f1f5f9" },
        code: { fontSize: 9, background: "#f1f5f9" },
        mark: { background: "#fef08a" },
      },
    }) as Content;
    fitImages(content);

    const doc: TDocumentDefinitions = {
      pageSize: "A4",
      pageMargins: [56, 64, 56, 64],
      info: { title: meta.title, author: meta.author, creator: "FIEP Docs" },
      defaultStyle: { font: "Roboto", fontSize: 10.5, lineHeight: 1.25, color: "#1e293b" },
      header: () => ({ text: meta.subtitle, fontSize: 8, color: "#64748b", margin: [56, 28, 56, 0] }),
      footer: (currentPage, pageCount) => ({
        text: `Página ${currentPage} de ${pageCount}`,
        alignment: "right",
        fontSize: 8,
        color: "#64748b",
        margin: [56, 24, 56, 0],
      }),
      content,
    };
    return await pdfmake.createPdf(doc).getBuffer();
  } finally {
    window.close();
  }
}

// ---------------------------------------------------------------- DOCX

export async function renderDocx(html: string, meta: ExportMeta): Promise<Buffer> {
  const { window } = new JSDOM("");
  let prepared: string;
  try {
    prepared = await inlineImages(html, window);
    // O conversor ignora <mark>; vira um span com fundo amarelo (ou a cor escolhida no editor).
    const container = window.document.createElement("div");
    container.innerHTML = prepared;
    container.querySelectorAll("mark").forEach((mark) => {
      const span = window.document.createElement("span");
      const color = (mark as HTMLElement).style.backgroundColor || mark.getAttribute("data-color") || "#fef08a";
      span.setAttribute("style", `background-color:${color}`);
      span.innerHTML = mark.innerHTML;
      mark.replaceWith(span);
    });
    prepared = container.innerHTML;
  } finally {
    window.close();
  }
  const header = `<p style="font-size:8pt;color:#64748b">${escapeHtml(meta.subtitle)}</p>`;
  const result = await HTMLtoDOCX(`<!DOCTYPE html><html><body>${prepared}</body></html>`, header, {
    title: meta.title,
    creator: meta.author,
    lastModifiedBy: meta.author,
    font: "Calibri",
    fontSize: 22, // meio-pontos: 11pt
    header: true,
    footer: true,
    pageNumber: true,
    margins: { top: 1440, right: 1134, bottom: 1440, left: 1134 },
    table: { row: { cantSplit: true } },
    lang: "pt-BR",
  });
  if (Buffer.isBuffer(result)) return result;
  if (result instanceof ArrayBuffer) return Buffer.from(result);
  return Buffer.from(await (result as Blob).arrayBuffer());
}
