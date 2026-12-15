"use client";

import { useActionState, useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions/types";
import { LayoutTemplate, MoreHorizontal, Pencil, Printer, Trash2, Unlock } from "lucide-react";
import { toast } from "sonner";
import { deleteDocument, forceUnlock, updateDocumentMeta } from "@/app/actions/documents";
import { saveAsTemplate } from "@/app/actions/templates";
import { DOCUMENT_CATEGORIES } from "@/lib/constants";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Field, FormError, Input, Select, Textarea } from "../ui/form";

type Doc = { id: string; title: string; description: string | null; category: string; tags: string | null; kind?: string };

export function DocumentMenu({ doc, canEdit, canManage, isLocked }: { doc: Doc; canEdit: boolean; canManage: boolean; isLocked: boolean }) {
  const [editOpen, setEditOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [state, action, saving] = useActionState(async (prev: ActionResult | null, formData: FormData) => {
    const r = await updateDocumentMeta(doc.id, prev, formData);
    if (r.ok) {
      toast.success(r.message);
      setEditOpen(false);
    }
    return r;
  }, null);

  return (
    <>
      <details className="relative">
        <summary className="list-none">
          <span className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md bg-white text-slate-600 shadow-sm ring-1 ring-slate-300 hover:bg-slate-50">
            <MoreHorizontal className="h-4 w-4" />
          </span>
        </summary>
        <div className="absolute right-0 z-30 mt-1 w-56 rounded-lg bg-white p-1 shadow-lg ring-1 ring-slate-200">
          <MenuItem icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>
            Imprimir
          </MenuItem>
          {canEdit && (
            <MenuItem icon={<Pencil className="h-4 w-4" />} onClick={() => setEditOpen(true)}>
              Editar informações
            </MenuItem>
          )}
          {canEdit && doc.kind === "EDITOR" && (
            <MenuItem icon={<LayoutTemplate className="h-4 w-4" />} onClick={() => setTemplateOpen(true)}>
              Salvar como modelo
            </MenuItem>
          )}
          {canManage && isLocked && (
            <MenuItem
              icon={<Unlock className="h-4 w-4" />}
              onClick={() =>
                startTransition(async () => {
                  const r = await forceUnlock(doc.id);
                  if (r.ok) toast.success(r.message);
                  else toast.error(r.error);
                })
              }
            >
              Liberar bloqueio de edição
            </MenuItem>
          )}
          {canManage && (
            <MenuItem
              danger
              icon={<Trash2 className="h-4 w-4" />}
              disabled={pending}
              onClick={() => {
                if (confirm("Excluir este documento? Ele deixará de aparecer no projeto, mas o histórico fica guardado para auditoria.")) {
                  startTransition(async () => {
                    const r = await deleteDocument(doc.id);
                    if (r && !r.ok) toast.error(r.error);
                  });
                }
              }}
            >
              Excluir documento
            </MenuItem>
          )}
        </div>
      </details>

      <Dialog open={editOpen} onClose={() => setEditOpen(false)} title="Informações do documento">
        <form action={action} className="space-y-4">
          <Field label="Título" htmlFor="title">
            <Input id="title" name="title" defaultValue={doc.title} required minLength={3} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Categoria" htmlFor="category">
              <Select id="category" name="category" defaultValue={doc.category}>
                {Object.entries(DOCUMENT_CATEGORIES).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </Select>
            </Field>
            <Field label="Tags" htmlFor="tags" hint="Separadas por vírgula">
              <Input id="tags" name="tags" defaultValue={doc.tags?.split(",").join(", ") ?? ""} />
            </Field>
          </div>
          <Field label="Descrição" htmlFor="description">
            <Textarea id="description" name="description" defaultValue={doc.description ?? ""} rows={3} />
          </Field>
          <FormError message={state && !state.ok ? state.error : undefined} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={saving}>{saving ? "Salvando..." : "Salvar"}</Button>
          </div>
        </form>
      </Dialog>
      <SaveTemplateDialog open={templateOpen} onClose={() => setTemplateOpen(false)} doc={doc} canManage={canManage} />
    </>
  );
}

function MenuItem({ icon, children, onClick, danger, disabled }: { icon: React.ReactNode; children: React.ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={(e) => {
        (e.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open");
        onClick();
      }}
      className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm disabled:opacity-50 ${danger ? "text-rose-600 hover:bg-rose-50" : "text-slate-700 hover:bg-slate-100"}`}
    >
      {icon}
      {children}
    </button>
  );
}

function SaveTemplateDialog({ open, onClose, doc, canManage }: { open: boolean; onClose: () => void; doc: Doc; canManage: boolean }) {
  const [name, setName] = useState(doc.title);
  const [description, setDescription] = useState("");
  const [scope, setScope] = useState<"project" | "global">("project");
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();
  return (
    <Dialog open={open} onClose={onClose} title="Salvar como modelo" description="O conteúdo atual deste documento vira um ponto de partida em “Novo documento”. O documento não muda.">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setError(undefined);
          start(async () => {
            const r = await saveAsTemplate({ documentId: doc.id, name, description, scope });
            if (!r.ok) return setError(r.error);
            toast.success(r.message);
            onClose();
          });
        }}
      >
        <Field label="Nome do modelo" htmlFor="tpl-name">
          <Input id="tpl-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={3} autoFocus />
        </Field>
        <Field label="Descrição (opcional)" htmlFor="tpl-desc" hint="Quando usar este modelo?">
          <Textarea id="tpl-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex.: Use para contratos de prestação de serviço com clientes externos." />
        </Field>
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium text-slate-700">Quem pode usar</legend>
          {(
            [
              { key: "project", title: "Este projeto", text: "Aparece só para quem cria documentos neste projeto." },
              { key: "global", title: "Toda a organização", text: canManage ? "Aparece em todos os projetos." : "Só o responsável pelo projeto pode criar modelos para todos." },
            ] as const
          ).map((o) => (
            <label key={o.key} className={`flex cursor-pointer items-start gap-2.5 rounded-lg p-2.5 ring-1 ${scope === o.key ? "bg-brand-50 ring-brand-300" : "ring-slate-200"} ${o.key === "global" && !canManage ? "cursor-not-allowed opacity-60" : ""}`}>
              <input type="radio" name="tpl-scope" checked={scope === o.key} disabled={o.key === "global" && !canManage} onChange={() => setScope(o.key)} className="mt-0.5 accent-brand-600" />
              <span>
                <span className="block text-sm font-medium text-slate-800">{o.title}</span>
                <span className="block text-xs text-slate-500">{o.text}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={busy || name.trim().length < 3}>{busy ? "Salvando..." : "Salvar modelo"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
