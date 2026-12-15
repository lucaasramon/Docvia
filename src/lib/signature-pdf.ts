import "server-only";
import { NextResponse } from "next/server";
import { db } from "./db";
import { renderPdf } from "./export";
import { signaturePageHtml } from "./signatures";
import { formatDateTime, versionLabel } from "./utils";

/** PDF do documento assinado: o conteúdo da versão + a página de assinaturas (arquivos: só o certificado). */
export async function signedPdfResponse(requestId: string) {
  const request = await db.signatureRequest.findUnique({
    where: { id: requestId },
    include: {
      document: { include: { project: { select: { name: true } } } },
      version: { include: { createdBy: { select: { name: true } } } },
      createdBy: { select: { name: true } },
      signers: true,
    },
  });
  if (!request) return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  const { document: doc, version } = request;
  const page = signaturePageHtml({ ...request, createdBy: request.createdBy.name });
  const body =
    version.contentHtml !== null
      ? `${version.contentHtml}${page}`
      : `<h1>Certificado de assinaturas</h1><p>Arquivo: <strong>${version.fileName ?? "arquivo"}</strong> (${versionLabel(version)}). O arquivo original pode ser baixado no FIEP Docs.</p>${page}`;
  const pdf = await renderPdf(body, {
    title: doc.title,
    author: version.createdBy.name,
    subtitle: `${doc.project.name} · ${doc.code} · ${versionLabel(version)} · ${formatDateTime(version.createdAt)} · ${request.status === "CONCLUIDA" ? "assinado por todos" : "assinaturas em andamento"}`,
  });
  const fileName = `${doc.code} - ${doc.title} (${versionLabel(version)}) - assinaturas.pdf`.replace(/[\\/:*?"<>|]/g, "-");
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
