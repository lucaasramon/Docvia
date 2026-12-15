import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { signedPdfResponse } from "@/lib/signature-pdf";

/** PDF com a página de assinaturas, pelo link pessoal de quem assina (sem login). */
export async function GET(_request: Request, ctx: RouteContext<"/assinar/[token]/pdf">) {
  const { token } = await ctx.params;
  const signer = await db.signatureSigner.findUnique({ where: { token }, include: { request: { include: { document: true } } } });
  if (!signer || signer.request.document.deletedAt || signer.status === "AGUARDANDO") {
    return NextResponse.json({ error: "Link inválido." }, { status: 404 });
  }
  return signedPdfResponse(signer.requestId);
}
