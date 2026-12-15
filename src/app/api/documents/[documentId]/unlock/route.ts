import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

/** Chamado via navigator.sendBeacon quando o usuário fecha a aba do editor. */
export async function POST(_request: Request, ctx: RouteContext<"/api/documents/[documentId]/unlock">) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse(null, { status: 401 });
  const { documentId } = await ctx.params;
  await db.document.updateMany({
    where: { id: documentId, lockedById: user.id },
    data: { lockedById: null, lockedAt: null },
  });
  return new NextResponse(null, { status: 204 });
}
