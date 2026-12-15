import { NextResponse } from "next/server";
import { resolveShareLink } from "@/lib/share";
import { parseExportFormat, versionExportResponse } from "@/lib/downloads";

/** Exporta em PDF/Word um documento compartilhado por link público, se o link permitir download. */
export async function GET(request: Request, ctx: RouteContext<"/api/share/[token]/export">) {
  const { token } = await ctx.params;
  const share = await resolveShareLink(token);
  if (!share.ok) return NextResponse.json({ error: "Link indisponível." }, { status: 404 });
  if (!share.link.allowDownload) return NextResponse.json({ error: "O download não foi liberado neste link." }, { status: 403 });
  const format = parseExportFormat(new URL(request.url).searchParams.get("format"));
  if (!format) return NextResponse.json({ error: "Formato inválido. Use pdf ou docx." }, { status: 400 });
  return versionExportResponse(share.document, share.version, format);
}
