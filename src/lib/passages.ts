import "server-only";
import { db } from "./db";

/** Trecho de um link "?trecho=…", só se for deste documento. */
export async function getPassage(id: unknown, documentId: string) {
  if (typeof id !== "string" || !/^[\w-]{4,32}$/.test(id)) return null;
  const passage = await db.passageLink.findFirst({
    where: { id, documentId },
    select: { quote: true, prefix: true, suffix: true },
  });
  return passage;
}
