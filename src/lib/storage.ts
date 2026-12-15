import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// Armazenamento em disco local. Para produção, troque por um storage
// corporativo (Azure Blob, S3, file server) mantendo a mesma interface.
const STORAGE_DIR = path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.STORAGE_DIR ?? "./storage");

function resolveKey(key: string) {
  const full = path.resolve(STORAGE_DIR, key);
  if (!full.startsWith(STORAGE_DIR + path.sep)) throw new Error("Chave de arquivo inválida.");
  return full;
}

export function checksumOf(data: Buffer) {
  return createHash("sha256").update(data).digest("hex");
}

export async function saveFile(documentId: string, data: Buffer, originalName: string) {
  const ext = path.extname(originalName).toLowerCase().replace(/[^.a-z0-9]/g, "");
  const key = path.posix.join(documentId, `${randomUUID()}${ext}`);
  const full = resolveKey(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data);
  return { storageKey: key, checksum: checksumOf(data) };
}

export async function readStoredFile(key: string) {
  return readFile(resolveKey(key));
}
