"use client";

import { useActionState, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, FilePlus2, FileText, LayoutTemplate, Upload } from "lucide-react";
import { toast } from "sonner";
import { createDocument } from "@/app/actions/documents";
import { DOCUMENT_CATEGORIES } from "@/lib/constants";
import type { TemplateOption } from "@/lib/template-library";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Field, FormError, Input, Select, Textarea } from "./ui/form";

/** Modelo como aparece na galeria (sem o HTML, para a página ficar leve). */
export type TemplateCard = Omit<TemplateOption, "html">;

const ORIGIN_LABEL: Record<TemplateCard["origin"], string> = { SISTEMA: "Padrão", ORG: "Da organização", PROJETO: "Deste projeto" };

export function NewDocumentDialog({ projectId, templates }: { projectId: string; templates: TemplateCard[] }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"EDITOR" | "ARQUIVO">("EDITOR");
  const [category, setCategory] = useState("REQUISITOS");
  const [picked, setPicked] = useState<string | null>(null);
  // Sem escolha manual, sugere o modelo da categoria (o da equipe primeiro, depois o padrão).
  const suggested = useMemo(
    () => templates.find((t) => t.origin !== "SISTEMA" && t.category === category)?.key ?? templates.find((t) => t.origin === "SISTEMA" && t.category === category)?.key ?? "BLANK",
    [templates, category],
  );
  const template = picked ?? suggested;
  const [state, action, pending] = useActionState(createDocument, null);
  const [uploadError, setUploadError] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const router = useRouter();

  async function handleUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setUploadError(undefined);
    setUploading(true);
    const form = new FormData(e.currentTarget);
    form.set("mode", "new");
    const res = await fetch("/api/upload", { method: "POST", body: form });
    const json = await res.json().catch(() => ({ error: "Falha no envio." }));
    setUploading(false);
    if (!res.ok) return setUploadError(json.error);
    toast.success("Documento enviado.");
    router.push(`/documents/${json.documentId}`);
  }

  const commonFields = (
    <>
      <input type="hidden" name="projectId" value={projectId} />
      <Field label="Título" htmlFor="title">
        <Input id="title" name="title" required minLength={3} placeholder="Ex.: Especificação de requisitos" autoFocus />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Categoria" htmlFor="category">
          <Select id="category" name="category" value={category} onChange={(e) => setCategory(e.target.value)}>
            {Object.entries(DOCUMENT_CATEGORIES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Tags" htmlFor="tags" hint="Separadas por vírgula">
          <Input id="tags" name="tags" placeholder="api, financeiro" />
        </Field>
      </div>
      <Field label="Descrição (opcional)" htmlFor="description">
        <Textarea id="description" name="description" rows={2} />
      </Field>
    </>
  );

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <FilePlus2 className="h-4 w-4" /> Novo documento
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Novo documento" className="max-w-2xl">
        <div className="mb-5 grid grid-cols-2 gap-2">
          {(
            [
              { key: "EDITOR", icon: FileText, title: "Escrever no sistema", desc: "Editor estilo Word com versionamento" },
              { key: "ARQUIVO", icon: Upload, title: "Enviar arquivo", desc: "PDF, DOCX, XLSX, imagens..." },
            ] as const
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setMode(opt.key)}
              className={cn(
                "rounded-lg p-3 text-left ring-1 transition",
                mode === opt.key ? "bg-brand-50 ring-2 ring-brand-500" : "ring-slate-200 hover:bg-slate-50",
              )}
            >
              <opt.icon className={cn("mb-1.5 h-5 w-5", mode === opt.key ? "text-brand-600" : "text-slate-400")} />
              <span className="block text-sm font-medium text-slate-900">{opt.title}</span>
              <span className="block text-xs text-slate-500">{opt.desc}</span>
            </button>
          ))}
        </div>

        {mode === "EDITOR" ? (
          <form action={action} className="space-y-4">
            {commonFields}
            <div>
              <p className="mb-1.5 flex items-center justify-between text-sm font-medium text-slate-700">
                <span className="flex items-center gap-1.5"><LayoutTemplate className="h-4 w-4 text-slate-400" /> Modelo</span>
                <span className="text-xs font-normal text-slate-500">{templates.length} disponíveis</span>
              </p>
              <input type="hidden" name="template" value={template} />
              <div role="radiogroup" aria-label="Modelo do documento" className="grid max-h-72 gap-2 overflow-y-auto rounded-lg bg-slate-50 p-2 ring-1 ring-slate-200 sm:grid-cols-2">
                {templates.map((t) => {
                  const selected = t.key === template;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setPicked(t.key)}
                      className={cn(
                        "relative flex flex-col rounded-lg bg-white p-2.5 text-left ring-1 transition",
                        selected ? "ring-2 ring-brand-500" : "ring-slate-200 hover:ring-slate-300",
                      )}
                    >
                      {selected && (
                        <span className="absolute top-2 right-2 flex h-4 w-4 items-center justify-center rounded-full bg-brand-600 text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                      <span className="pr-5 text-[13px] font-semibold text-slate-900">{t.label}</span>
                      <span className={cn("mt-0.5 w-fit rounded px-1.5 text-[10px] font-medium", t.origin === "SISTEMA" ? "bg-slate-100 text-slate-500" : "bg-brand-50 text-brand-700")}>
                        {ORIGIN_LABEL[t.origin]}
                        {t.createdBy && ` · ${t.createdBy}`}
                      </span>
                      {t.sections.length > 0 ? (
                        <span className="mt-2 space-y-0.5 border-l-2 border-slate-100 pl-2">
                          {t.sections.slice(1, 5).map((sec, i) => (
                            <span key={i} className="block truncate text-[11px] text-slate-500">{sec}</span>
                          ))}
                          {t.sections.length > 5 && <span className="block text-[11px] text-slate-400">+{t.sections.length - 5} seções</span>}
                        </span>
                      ) : (
                        <span className="mt-2 text-[11px] text-slate-400">{t.description ?? "Página em branco"}</span>
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs text-slate-500">Para criar um modelo da equipe, abra um documento e use ⋯ → “Salvar como modelo”.</p>
            </div>
            <FormError message={state && !state.ok ? state.error : undefined} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Criando..." : "Criar e abrir editor"}
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleUpload} className="space-y-4">
            {commonFields}
            <Field label="Arquivo" htmlFor="file" hint="Máximo 50 MB">
              <Input id="file" name="file" type="file" required className="h-auto py-1.5 file:mr-3 file:rounded file:border-0 file:bg-brand-50 file:px-2 file:py-1 file:text-brand-700" />
            </Field>
            <FormError message={uploadError} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={uploading}>
                {uploading ? "Enviando..." : "Enviar documento"}
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}
