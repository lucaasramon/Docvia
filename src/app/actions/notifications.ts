"use server";

import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";

/** Marca um aviso como lido (só os da própria pessoa). */
export async function markNotificationRead(id: string) {
  const user = await requireUser();
  await db.notification.updateMany({ where: { id, userId: user.id }, data: { read: true } });
}

export async function markAllNotificationsRead() {
  const user = await requireUser();
  await db.notification.updateMany({ where: { userId: user.id, read: false }, data: { read: true } });
}
