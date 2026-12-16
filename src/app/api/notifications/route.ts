import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

/** Avisos da pessoa logada: os 20 mais recentes + total não lido. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  // Quem saiu de um projeto restrito (ou nunca foi membro) não vê os avisos dos documentos dele.
  const hidden =
    user.role === "ADMIN"
      ? []
      : await db.document.findMany({
          where: { project: { organizationId: user.organizationId, restricted: true, members: { none: { userId: user.id } } } },
          select: { id: true },
        });
  const where = { userId: user.id, NOT: hidden.map((d) => ({ link: { startsWith: `/documents/${d.id}` } })) };
  const [items, unread] = await Promise.all([
    db.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { actor: { select: { name: true } } },
    }),
    db.notification.count({ where: { ...where, read: false } }),
  ]);
  return NextResponse.json(
    {
      unread,
      items: items.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        body: n.body,
        link: n.link,
        read: n.read,
        createdAt: n.createdAt.toISOString(),
        actor: n.actor?.name ?? null,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
