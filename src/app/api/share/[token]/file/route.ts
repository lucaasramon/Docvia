import { NextResponse } from "next/server";
import { resolveShareLink } from "@/lib/share";
import { versionFileResponse } from "@/lib/downloads";

/** Arquivo de um documento compartilhado por link público (sem login). */
export async function GET(request: Request, ctx: RouteContext<"/api/share/[token]/file">) {
  const { token } = await ctx.params;
  const share = await resolveShareLink(token);
  if (!share.ok) return NextResponse.json({ error: "Link indisponível." }, { status: 404 });
  const inline = new URL(request.url).searchParams.get("inline") === "1";
  // Sem download permitido, só a visualização no navegador (PDF/imagem).
  if (!inline && !share.link.allowDownload) return NextResponse.json({ error: "O download não foi liberado neste link." }, { status: 403 });
  return versionFileResponse(share.version, inline, "private, no-store");
}
