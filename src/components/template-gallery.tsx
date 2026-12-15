"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { Eye, FilePlus2, LayoutTemplate, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createDocument } from "@/app/actions/documents";
import { deleteTemplate } from "@/app/actions/templates";
import { DOCUMENT_CATEGORIES, type DocumentCategory } from "@/lib/constants";
import type { TemplateOption } from "@/lib/template-library";
import { cn, formatDate } from "@/lib/utils";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Dialog } from "./ui/dialog";
import { EmptyState } from "./ui/empty-state";
import { Field, FormError, Input, Select } from "./ui/form";

type Item = TemplateOption & { canDelete: boolean };

const FILTERS = [
  { key: "all", label: "Todos" },
  { key: "SISTEMA", label: "Padrão" },
  { key: "ORG", label: "Da organização" },
  { key: "PROJETO", label: "Dos meus projetos" },
] as const;

export function TemplateGallery({ templates, projects }: { templates: Item[]; projects: { id: string; name: string }[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [q, setQ] = useState("");
  const [preview, setPreview] = useState<Item | null>(null);
  const [using, setUsing] = useState<Item | null>(null);
  const [busy, start] = useTransition();

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    return templates.filter(
      (t) =>
        (filter === "all" || t.origin === filter) &&
        (!term || `${t.label} ${t.description ?? ""} ${t.sections.join(" ")} ${t.projectName ?? ""}`.toLowerCase().includes(term)),
    );
  }, [templates, filter, q]);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg bg-slate-200/60 p-1">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={cn("rounded-md px-3 py-1 text-sm font-medium", filter === f.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900")}
            >
              {f.label}
            </button>
          ))}
        </div>
        <label className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar modelo..." className="h-9 w-full rounded-md bg-white pr-3 pl-8 text-sm ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-500 focus:outline-none" />
        </label>
      </div>

      <p className="mb-4 rounded-lg bg-brand-50 px-4 py-2.5 text-sm text-brand-900 ring-1 ring-brand-100">
        Para criar um modelo da equipe, abra um documento já escrito e use o menu ⋯ → <strong>Salvar como modelo</strong>.
      </p>

      {visible.length === 0 ? (
        <Card>
          <EmptyState icon={<LayoutTemplate className="h-5 w-5" />} title="Nenhum modelo encontrado" description="Tente outro filtro ou outra busca." />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((t) => (
            <Card key={t.key} className="flex flex-col overflow-hidden">
              {/* Miniatura: os títulos do modelo como numa página. */}
              <button type="button" onClick={() => setPreview(t)} className="group relative h-36 overflow-hidden bg-slate-100 px-6 pt-4 text-left" title="Pré-visualizar">
                <span className="block h-full rounded-t-md bg-white px-4 pt-3 shadow-sm ring-1 ring-slate-200">
                  {t.sections.length ? (
                    t.sections.slice(0, 6).map((sec, i) => (
                      <span key={i} className={cn("block truncate", i === 0 ? "mb-1 text-[11px] font-bold text-slate-800" : "text-[10px] text-slate-500")}>
                        {sec}
                        {i > 0 && <span className="mt-0.5 mb-1 block h-1 w-4/5 rounded bg-slate-100" />}
                      </span>
                    ))
                  ) : (
                    <span className="block text-[11px] text-slate-400">Página em branco</span>
                  )}
                </span>
                <span className="absolute inset-0 flex items-center justify-center bg-slate-900/0 opacity-0 transition group-hover:bg-slate-900/30 group-hover:opacity-100">
                  <span className="flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-800 shadow"><Eye className="h-3.5 w-3.5" /> Ver modelo</span>
                </span>
              </button>
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-slate-900">{t.label}</h3>
                  <span className={cn("shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium", t.origin === "SISTEMA" ? "bg-slate-100 text-slate-500" : "bg-brand-50 text-brand-700")}>
                    {t.origin === "SISTEMA" ? "Padrão" : t.origin === "ORG" ? "Da organização" : t.projectName}
                  </span>
                </div>
                {t.description && <p className="mt-1 line-clamp-2 text-sm text-slate-500">{t.description}</p>}
                <p className="mt-1 flex-1 text-xs text-slate-400">
                  {t.category && DOCUMENT_CATEGORIES[t.category as DocumentCategory]}
                  {t.createdBy && ` · por ${t.createdBy}`}
                  {t.createdAt && ` em ${formatDate(t.createdAt)}`}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <Button size="sm" onClick={() => setUsing(t)} disabled={!projects.length} title={projects.length ? undefined : "Você não edita nenhum projeto ativo"}>
                    <FilePlus2 className="h-3.5 w-3.5" /> Usar este modelo
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setPreview(t)}>
                    <Eye className="h-3.5 w-3.5" /> Ver
                  </Button>
                  {t.canDelete && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="ml-auto text-slate-400 hover:text-rose-600"
                      disabled={busy}
                      title="Excluir modelo"
                      onClick={() => {
                        if (!confirm(`Excluir o modelo “${t.label}”? Os documentos já criados com ele não mudam.`)) return;
                        start(async () => {
                          const r = await deleteTemplate(t.key.slice(7));
                          if (r.ok) toast.success(r.message);
                          else toast.error(r.error);
                        });
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!preview} onClose={() => setPreview(null)} title={preview?.label ?? ""} description={preview?.description ?? undefined} className="max-w-3xl">
        {preview && (
          <>
            <div className="max-h-[60vh] overflow-y-auto rounded-lg bg-slate-100 p-4">
              <article className="rounded-md bg-white px-8 py-8 shadow-sm ring-1 ring-slate-200">
                <div className="doc-content" dangerouslySetInnerHTML={{ __html: preview.html }} />
              </article>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setPreview(null)}>Fechar</Button>
              <Button onClick={() => { setUsing(preview); setPreview(null); }} disabled={!projects.length}>
                <FilePlus2 className="h-4 w-4" /> Usar este modelo
              </Button>
            </div>
          </>
        )}
      </Dialog>

      {using && <UseTemplateDialog template={using} projects={projects} onClose={() => setUsing(null)} />}
    </>
  );
}

function UseTemplateDialog({ template, projects, onClose }: { template: Item; projects: { id: string; name: string }[]; onClose: () => void }) {
  const [state, action, pending] = useActionState(createDocument, null);
  const [projectId, setProjectId] = useState(template.projectId && projects.some((p) => p.id === template.projectId) ? template.projectId : projects[0]?.id ?? "");
  return (
    <Dialog open onClose={onClose} title={`Novo documento com “${template.label}”`} description="O documento é criado no projeto escolhido e abre no editor.">
      <form action={action} className="space-y-4">
        <input type="hidden" name="template" value={template.key} />
        <Field label="Projeto" htmlFor="use-project">
          <Select id="use-project" name="projectId" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            {projects
              .filter((p) => !template.projectId || p.id === template.projectId)
              .map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
          </Select>
        </Field>
        <Field label="Título" htmlFor="use-title">
          <Input id="use-title" name="title" required minLength={3} autoFocus placeholder={template.label} />
        </Field>
        <Field label="Categoria" htmlFor="use-category">
          <Select id="use-category" name="category" defaultValue={template.category ?? "OUTRO"}>
            {Object.entries(DOCUMENT_CATEGORIES).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </Select>
        </Field>
        <FormError message={state && !state.ok ? state.error : undefined} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={pending}>{pending ? "Criando..." : "Criar e abrir editor"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
