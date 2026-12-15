import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getProjectAccess } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { checksumOf, saveFile } from "@/lib/storage";
import { bumpVersion, getLatestVersion, normalizeTags, withUniqueCode } from "@/lib/documents";
import { DOCUMENT_CATEGORIES, MAX_UPLOAD_BYTES } from "@/lib/constants";
import { versionLabel } from "@/lib/utils";
import { submitChangeRequest } from "@/lib/change-requests";
import { hasFeature, limitBlock } from "@/lib/plan";

const ALLOWED_EXT = /\.(pdf|docx?|xlsx?|pptx?|odt|ods|odp|txt|md|csv|png|jpe?g|svg|zip|drawio|vsdx)$/i;

const newDocSchema = z.object({
  mode: z.literal("new"),
  projectId: z.string().min(1),
  title: z.string().trim().min(3, "O título precisa ter ao menos 3 caracteres.").max(200),
  description: z.string().trim().max(2000).optional(),
  category: z.enum(Object.keys(DOCUMENT_CATEGORIES) as [string, ...string[]]),
  tags: z.string().optional(),
});

const newVersionSchema = z.object({
  mode: z.literal("version"),
  documentId: z.string().min(1),
  changeSummary: z.string().trim().min(3, "Descreva brevemente o que foi alterado.").max(500),
  bump: z.enum(["major", "minor"]),
});

/** Upload de arquivo: cria um documento do tipo ARQUIVO ou publica nova versão de um existente. */
export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Selecione um arquivo." }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "Arquivo maior que o limite de 50 MB." }, { status: 400 });
  }
  if (!ALLOWED_EXT.test(file.name)) {
    return NextResponse.json({ error: "Tipo de arquivo não permitido." }, { status: 400 });
  }
  const fields = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string"));
  const buffer = Buffer.from(await file.arrayBuffer());
  const fileData = { fileName: file.name, mimeType: file.type || "application/octet-stream", fileSize: file.size };

  if (fields.mode === "new") {
    const parsed = newDocSchema.safeParse(fields);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
    const access = await getProjectAccess(user, parsed.data.projectId);
    if (!access.canEdit) return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
    const storageBlocked = await limitBlock(user.organizationId, "storage", file.size);
    if (storageBlocked) return NextResponse.json({ error: storageBlocked }, { status: 403 });

    const doc = await withUniqueCode(parsed.data.projectId, (code) => db.document.create({
      data: {
        projectId: parsed.data.projectId,
        code,
        title: parsed.data.title,
        description: parsed.data.description || null,
        category: parsed.data.category,
        tags: normalizeTags(parsed.data.tags),
        kind: "ARQUIVO",
        createdById: user.id,
      },
    }));
    const stored = await saveFile(doc.id, buffer, file.name);
    await db.documentVersion.create({
      data: { documentId: doc.id, major: 1, minor: 0, changeSummary: "Envio inicial", ...fileData, ...stored, createdById: user.id },
    });
    await audit({
      userId: user.id,
      projectId: doc.projectId,
      action: "DOCUMENT_CREATED",
      entityType: "DOCUMENT",
      entityId: doc.id,
      details: { title: doc.title, code: doc.code, fileName: file.name },
    });
    return NextResponse.json({ documentId: doc.id });
  }

  const parsed = newVersionSchema.safeParse(fields);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const doc = await db.document.findFirst({ where: { id: parsed.data.documentId, deletedAt: null, project: { organizationId: user.organizationId } } });
  if (!doc) return NextResponse.json({ error: "Documento não encontrado." }, { status: 404 });
  if (doc.kind !== "ARQUIVO") return NextResponse.json({ error: "Documento não é do tipo arquivo." }, { status: 400 });
  const access = await getProjectAccess(user, doc.projectId);
  if (!access.canEdit) return NextResponse.json({ error: "Sem permissão (ou o projeto está arquivado)." }, { status: 403 });

  const latest = await getLatestVersion(doc.id);
  if (latest?.checksum === checksumOf(buffer)) {
    return NextResponse.json({ error: "Este arquivo é idêntico à versão atual." }, { status: 400 });
  }
  const storageBlocked = await limitBlock(user.organizationId, "storage", file.size);
  if (storageBlocked) return NextResponse.json({ error: storageBlocked }, { status: 403 });
  const stored = await saveFile(doc.id, buffer, file.name);

  if (!access.canManage && latest && (await hasFeature(user.organizationId, "approval"))) {
    // Editor: o arquivo novo fica aguardando a aprovação do responsável.
    const request = await submitChangeRequest({
      user,
      doc,
      baseVersionId: latest.id,
      changeSummary: parsed.data.changeSummary,
      bump: parsed.data.bump,
      content: { ...fileData, ...stored },
    });
    return NextResponse.json({ documentId: doc.id, pending: true, requestId: request.id });
  }

  const next = bumpVersion(latest, parsed.data.bump);
  const version = await db.documentVersion.create({
    data: { documentId: doc.id, ...next, changeSummary: parsed.data.changeSummary, ...fileData, ...stored, createdById: user.id },
  });
  if (doc.status === "APROVADO") await db.document.update({ where: { id: doc.id }, data: { status: "EM_REVISAO" } });
  else await db.document.update({ where: { id: doc.id }, data: { updatedAt: new Date() } });
  await audit({
    userId: user.id,
    projectId: doc.projectId,
    action: "VERSION_CREATED",
    entityType: "VERSION",
    entityId: version.id,
    details: { title: doc.title, version: versionLabel(version), changeSummary: parsed.data.changeSummary },
  });
  return NextResponse.json({ documentId: doc.id, versionId: version.id });
}
