import "server-only";
import JSZip from "jszip";
import mammoth from "mammoth";
import { extractText } from "unpdf";

/** Tamanho máximo do arquivo enviado para análise e do texto extraído que vai para a IA. */
export const MAX_ANALYSIS_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_ANALYSIS_TEXT_CHARS = 200_000;

export const ANALYSIS_ACCEPT = ".pdf,.docx,.xlsx,.txt,.md,.csv,.html,.htm,.json";

export class FileReadError extends Error {}

const ext = (name: string) => name.toLowerCase().split(".").pop() ?? "";

const decodeXml = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&");

/** Planilha .xlsx em texto: uma linha por linha da planilha, células separadas por " | ". */
async function xlsxToText(buffer: Buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const shared: string[] = [];
  const sharedXml = await zip.file("xl/sharedStrings.xml")?.async("string");
  if (sharedXml) {
    for (const si of sharedXml.match(/<si>[\s\S]*?<\/si>/g) ?? []) {
      shared.push(decodeXml((si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) ?? []).map((t) => t.replace(/<[^>]+>/g, "")).join("")));
    }
  }
  const workbook = (await zip.file("xl/workbook.xml")?.async("string")) ?? "";
  const names = [...workbook.matchAll(/<sheet [^>]*name="([^"]+)"/g)].map((m) => decodeXml(m[1]));
  const sheets = Object.keys(zip.files)
    .filter((f) => /^xl\/worksheets\/sheet\d+\.xml$/.test(f))
    .sort((a, b) => Number(a.match(/\d+/g)!.pop()) - Number(b.match(/\d+/g)!.pop()));

  const out: string[] = [];
  for (const [i, path] of sheets.entries()) {
    const xml = await zip.file(path)!.async("string");
    out.push(`## Planilha: ${names[i] ?? `Planilha ${i + 1}`}`);
    for (const row of xml.match(/<row[^>]*>[\s\S]*?<\/row>/g) ?? []) {
      const cells: string[] = [];
      for (const c of row.match(/<c [^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) ?? []) {
        const type = c.match(/ t="(\w+)"/)?.[1];
        const v = c.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        const inline = c.match(/<is>[\s\S]*?<\/is>/)?.[0];
        let value = "";
        if (type === "s" && v !== undefined) value = shared[Number(v)] ?? "";
        else if (type === "inlineStr" && inline) value = decodeXml(inline.replace(/<[^>]+>/g, ""));
        else if (v !== undefined) value = decodeXml(v);
        cells.push(value.trim());
      }
      if (cells.some(Boolean)) out.push(cells.join(" | "));
    }
  }
  return out.join("\n");
}

/** Extrai o texto de um arquivo para a IA analisar. Lança FileReadError com mensagem pronta para a tela. */
export async function extractFileText(fileName: string, buffer: Buffer): Promise<string> {
  const type = ext(fileName);
  let text: string;
  try {
    if (type === "pdf") {
      const { text: pdfText } = await extractText(new Uint8Array(buffer), { mergePages: true });
      text = pdfText;
    } else if (type === "docx") {
      text = (await mammoth.extractRawText({ buffer })).value;
    } else if (type === "xlsx") {
      text = await xlsxToText(buffer);
    } else if (["txt", "md", "csv", "json"].includes(type)) {
      text = buffer.toString("utf8");
    } else if (type === "html" || type === "htm") {
      text = buffer
        .toString("utf8")
        .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
        .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, "\n")
        .replace(/<[^>]+>/g, " ");
    } else {
      throw new FileReadError("Formato não suportado. Envie PDF, Word (.docx), Excel (.xlsx), TXT, Markdown, CSV ou HTML.");
    }
  } catch (e) {
    if (e instanceof FileReadError) throw e;
    console.error("[file-text]", e);
    throw new FileReadError("Não foi possível ler este arquivo. Ele pode estar corrompido ou protegido por senha.");
  }
  text = text.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < 20) {
    throw new FileReadError(
      type === "pdf" ? "Não encontramos texto neste PDF. Se ele for digitalizado (imagem), converta para texto antes (OCR)." : "O arquivo não tem texto suficiente para analisar.",
    );
  }
  return text;
}
