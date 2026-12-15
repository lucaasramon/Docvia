import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { versionFileResponse } from "@/lib/downloads";

/** Arquivo (PDF, Word...) que está sendo assinado, pelo link pessoal. ?inline=1 abre no navegador. */
export async function GET(request: Request, ctx: RouteContext<"/assinar/[token]/arquivo">) {
  const { token } = await ctx.params;
  const signer = await db.signatureSigner.findUnique({ where: { token }, include: { request: { include: { document: true, version: true } } } });
  if (!signer || signer.request.document.deletedAt || signer.status === "AGUARDANDO" || !signer.request.version.storageKey) {
    return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  }
  return versionFileResponse(signer.request.version, new URL(request.url).searchParams.get("inline") === "1");
}
