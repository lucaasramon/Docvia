import "server-only";
import { NextResponse } from "next/server";
import { readStoredFile } from "./storage";
import { formatDateTime, versionLabel } from "./utils";
import { EXPORT_FORMATS, renderDocx, renderPdf, type ExportFormat } from "./export";

const CONTENT_TYPES: Record<ExportFormat, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

type StoredVersion = { storageKey: string | null; mimeType: string | null; fileName: string | null };

/** Resposta com o arquivo enviado de uma versão. `inline` abre no navegador só para tipos seguros. */
export async function versionFileResponse(version: StoredVersion, inline: boolean, cacheControl = "private, max-age=0") {
  if (!version.storageKey) return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  const data = await readStoredFile(version.storageKey).catch(() => null);
  if (!data) return NextResponse.json({ error: "Arquivo não encontrado no armazenamento." }, { status: 404 });
  const safeInline = inline && /^(application\/pdf|image\/(png|jpe?g)|text\/plain)$/.test(version.mimeType ?? "");
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": version.mimeType ?? "application/octet-stream",
      "Content-Length": String(data.length),
      "Content-Disposition": `${safeInline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(version.fileName ?? "arquivo")}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": cacheControl,
    },
  });
}

export function parseExportFormat(value: string | null): ExportFormat | null {
  const format = (value ?? "docx") as ExportFormat;
  return EXPORT_FORMATS.includes(format) ? format : null;
}

/** Resposta com a versão exportada em PDF ou Word. */
export async function versionExportResponse(
  doc: { code: string; title: string; projectName: string },
  version: { major: number; minor: number; contentHtml: string | null; createdAt: Date; createdBy: string },
  format: ExportFormat,
) {
  if (!version.contentHtml) return NextResponse.json({ error: "Versão sem conteúdo." }, { status: 404 });
  const meta = {
    title: doc.title,
    author: version.createdBy,
    subtitle: `${doc.projectName} · ${doc.code} · ${versionLabel(version)} · ${formatDateTime(version.createdAt)} · ${version.createdBy}`,
  };
  const body = format === "pdf" ? await renderPdf(version.contentHtml, meta) : await renderDocx(version.contentHtml, meta);
  const fileName = `${doc.code} - ${doc.title} (${versionLabel(version)}).${format}`.replace(/[\\/:*?"<>|]/g, "-");
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": CONTENT_TYPES[format],
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
