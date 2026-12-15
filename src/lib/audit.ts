import "server-only";
import { db } from "./db";

export async function audit(params: {
  userId: string;
  projectId?: string | null;
  action: string;
  entityType: "PROJECT" | "DOCUMENT" | "VERSION" | "MEMBER" | "COMMENT";
  entityId: string;
  details?: Record<string, unknown>;
}) {
  await db.auditLog.create({
    data: {
      userId: params.userId,
      projectId: params.projectId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      details: params.details ? JSON.stringify(params.details) : null,
    },
  });
}
