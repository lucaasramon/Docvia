"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown, Download, Eye, FilePenLine, FileText, Lock, Paperclip, Search, Upload } from "lucide-react";
import { DOCUMENT_CATEGORIES, DOCUMENT_STATUS, type DocumentCategory } from "@/lib/constants";
import { cn, formatDateTime, timeAgo } from "@/lib/utils";
import { StatusBadge } from "./ui/badge";
import { Avatar } from "./ui/avatar";
import { ExportMenu } from "./document/export-menu";
import { Input, Select } from "./ui/form";

export type DocumentRow = {
  id: string;
  code: string;
  title: string;
  category: string;
  kind: string;
  status: string;
  tags: string[];
  version: string;
  versionCount: number;
  latestVersionId: string | null;
  updatedAt: string;
  updatedBy: string;
  lockedBy: string | null;
};

type SortKey = "code" | "title" | "version" | "updatedAt" | "updatedBy" | "status";

export function DocumentsTable({ rows, canEdit }: { rows: DocumentRow[]; canEdit: boolean }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "updatedAt", dir: "desc" });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rows.filter(
      (r) =>
        (!status || r.status === status) &&
        (!category || r.category === category) &&
        (!q || [r.title, r.code, r.updatedBy, ...r.tags].some((v) => v.toLowerCase().includes(q))),
    );
    const dir = sort.dir === "asc" ? 1 : -1;
    return list.sort((a, b) => {
      const av = a[sort.key];
      const bv = b[sort.key];
      if (sort.key === "version") {
        const [am, an] = av.slice(1).split(".").map(Number);
        const [bm, bn] = bv.slice(1).split(".").map(Number);
        return (am - bm || an - bn) * dir;
      }
      return av.localeCompare(bv, "pt-BR", { numeric: true }) * dir;
    });
  }, [rows, query, status, category, sort]);

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "updatedAt" ? "desc" : "asc" }));

  const thProps = { sort, onSort: toggleSort };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filtrar por nome, código, tag ou autor..." className="pl-9" />
        </div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto" aria-label="Status">
          <option value="">Todos os status</option>
          {Object.entries(DOCUMENT_STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </Select>
        <Select value={category} onChange={(e) => setCategory(e.target.value)} className="w-auto" aria-label="Categoria">
          <option value="">Todas as categorias</option>
          {Object.entries(DOCUMENT_CATEGORIES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-slate-50/80">
            <tr>
              <Th {...thProps} k="code" className="w-24">Código</Th>
              <Th {...thProps} k="title">Documento</Th>
              <Th {...thProps} k="version" className="w-24">Versão</Th>
              <Th {...thProps} k="status" className="w-32">Status</Th>
              <Th {...thProps} k="updatedAt" className="w-44">Última alteração</Th>
              <Th {...thProps} k="updatedBy" className="w-48">Alterado por</Th>
              <th className="w-32 px-4 py-2.5 text-right text-xs font-semibold text-slate-500">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((r) => (
              <tr key={r.id} className="group hover:bg-slate-50/70">
                <td className="px-4 py-3 font-mono text-xs text-slate-500">{r.code}</td>
                <td className="px-4 py-3">
                  <Link href={`/documents/${r.id}`} className="flex items-start gap-2.5">
                    {r.kind === "ARQUIVO" ? (
                      <Paperclip className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    ) : (
                      <FileText className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" />
                    )}
                    <span className="min-w-0">
                      <span className="block font-medium text-slate-900 group-hover:text-brand-700">{r.title}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        {DOCUMENT_CATEGORIES[r.category as DocumentCategory] ?? r.category}
                        {r.tags.map((t) => (
                          <span key={t} className="rounded bg-slate-100 px-1.5 text-[11px] text-slate-600">
                            #{t}
                          </span>
                        ))}
                        {r.lockedBy && (
                          <span className="inline-flex items-center gap-1 text-amber-700">
                            <Lock className="h-3 w-3" /> em edição por {r.lockedBy}
                          </span>
                        )}
                      </span>
                    </span>
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <span className="font-mono text-xs font-semibold text-slate-700">{r.version}</span>
                  <span className="block text-[11px] text-slate-400">{r.versionCount} {r.versionCount === 1 ? "versão" : "versões"}</span>
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={r.status} />
                </td>
                <td className="px-4 py-3 text-slate-600" title={formatDateTime(r.updatedAt)}>
                  {formatDateTime(r.updatedAt)}
                  <span className="block text-[11px] text-slate-400">{timeAgo(r.updatedAt)}</span>
                </td>
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2 text-slate-700">
                    <Avatar name={r.updatedBy} className="h-6 w-6 text-[10px]" />
                    <span className="truncate">{r.updatedBy}</span>
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <RowAction href={`/documents/${r.id}`} title="Visualizar" icon={<Eye className="h-4 w-4" />} />
                    {canEdit && r.kind === "EDITOR" && (
                      <RowAction href={`/documents/${r.id}/edit`} title="Editar (gera nova versão)" icon={<FilePenLine className="h-4 w-4" />} />
                    )}
                    {canEdit && r.kind === "ARQUIVO" && (
                      <RowAction href={`/documents/${r.id}?upload=1`} title="Enviar nova versão" icon={<Upload className="h-4 w-4" />} />
                    )}
                    {r.latestVersionId &&
                      (r.kind === "ARQUIVO" ? (
                        <RowAction href={`/api/files/${r.latestVersionId}`} title="Baixar" icon={<Download className="h-4 w-4" />} download />
                      ) : (
                        <ExportMenu documentId={r.id} compact />
                      ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="px-4 py-10 text-center text-sm text-slate-500">
            {rows.length === 0 ? "Nenhum documento neste projeto ainda." : "Nenhum documento encontrado com esses filtros."}
          </p>
        )}
      </div>
      <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-400">
        {filtered.length} de {rows.length} documento(s)
      </p>
    </div>
  );
}

function Th({
  k,
  sort,
  onSort,
  children,
  className,
}: {
  k: SortKey;
  sort: { key: SortKey; dir: "asc" | "desc" };
  onSort: (k: SortKey) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <th className={cn("px-4 py-2.5 text-left text-xs font-semibold text-slate-500", className)}>
      <button type="button" onClick={() => onSort(k)} className="inline-flex items-center gap-1 hover:text-slate-800">
        {children}
        {sort.key === k ? (
          sort.dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
        ) : (
          <ChevronsUpDown className="h-3 w-3 opacity-40" />
        )}
      </button>
    </th>
  );
}

function RowAction({ href, title, icon, download }: { href: string; title: string; icon: React.ReactNode; download?: boolean }) {
  const cls = "rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-brand-700 hover:shadow-sm hover:ring-1 hover:ring-slate-200";
  if (download)
    return (
      <a href={href} title={title} aria-label={title} className={cls}>
        {icon}
      </a>
    );
  return (
    <Link href={href} title={title} aria-label={title} className={cls}>
      {icon}
    </Link>
  );
}
