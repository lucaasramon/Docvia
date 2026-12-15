"use client";

import { useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { countActiveFilters, DEFAULT_FILTERS, type CommentFilters } from "@/lib/comment-filters";
import { cn } from "@/lib/utils";

const selectClass = "h-8 rounded-md bg-white px-2 text-xs text-slate-700 ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-500 focus:outline-none";

/** Barra de filtros dos comentários. `compact` (barra lateral): busca + autor + situação, o resto em "Mais filtros". */
export function CommentFilterBar({
  filters,
  onChange,
  authors,
  versions,
  compact,
}: {
  filters: CommentFilters;
  onChange: (f: CommentFilters) => void;
  authors: string[];
  versions: string[];
  compact?: boolean;
}) {
  const [more, setMore] = useState(false);
  const set = <K extends keyof CommentFilters>(k: K, v: CommentFilters[K]) => onChange({ ...filters, [k]: v });
  const active = countActiveFilters(filters);
  const showAll = !compact || more;

  return (
    <div className={cn("space-y-2", compact ? "px-4 py-3" : "")}>
      <div className="flex flex-wrap items-center gap-2">
        <label className={cn("relative", compact ? "min-w-0 flex-1" : "w-full max-w-xs")}>
          <Search className="pointer-events-none absolute top-2 left-2 h-4 w-4 text-slate-400" />
          <input
            value={filters.q}
            onChange={(e) => set("q", e.target.value)}
            placeholder="Buscar nos comentários..."
            aria-label="Buscar nos comentários"
            className="h-8 w-full rounded-md bg-white pr-2 pl-7 text-xs ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-500 focus:outline-none"
          />
        </label>
        <select aria-label="Situação" value={filters.status} onChange={(e) => set("status", e.target.value as CommentFilters["status"])} className={selectClass}>
          <option value="open">Em aberto</option>
          <option value="resolved">Resolvidos</option>
          <option value="all">Todos</option>
        </select>
        {!compact && <AuthorSelect value={filters.author} authors={authors} onChange={(v) => set("author", v)} />}
        {compact && (
          <button
            type="button"
            onClick={() => setMore((v) => !v)}
            className={cn("flex h-8 items-center gap-1 rounded-md px-2 text-xs ring-1", more || active > 1 ? "bg-brand-50 text-brand-700 ring-brand-200" : "bg-white text-slate-600 ring-slate-300 hover:bg-slate-50")}
            aria-expanded={more}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" /> Filtros
          </button>
        )}
      </div>

      {showAll && (
        <div className="flex flex-wrap items-center gap-2">
          {compact && <AuthorSelect value={filters.author} authors={authors} onChange={(v) => set("author", v)} />}
          <select aria-label="Tipo" value={filters.kind} onChange={(e) => set("kind", e.target.value as CommentFilters["kind"])} className={selectClass}>
            <option value="all">Todos os tipos</option>
            <option value="anchored">Sobre um trecho do texto</option>
            <option value="general">Gerais (sem trecho)</option>
            <option value="suggestion">Com sugestão de texto</option>
            <option value="ai">Feitos pela IA</option>
          </select>
          <select aria-label="Respostas" value={filters.reply} onChange={(e) => set("reply", e.target.value as CommentFilters["reply"])} className={selectClass}>
            <option value="all">Com ou sem resposta</option>
            <option value="awaiting_me">Aguardando minha resposta</option>
            <option value="unanswered">Sem nenhuma resposta</option>
            <option value="mentions_me">Que me mencionam</option>
          </select>
          {versions.length > 1 && (
            <select aria-label="Versão" value={filters.version} onChange={(e) => set("version", e.target.value)} className={selectClass}>
              <option value="">Todas as versões</option>
              {versions.map((v) => (
                <option key={v} value={v}>Feitos na {v}</option>
              ))}
            </select>
          )}
          <select aria-label="Ordenar" value={filters.sort} onChange={(e) => set("sort", e.target.value as CommentFilters["sort"])} className={selectClass}>
            <option value="recent">Mais recentes</option>
            <option value="activity">Última atividade</option>
            <option value="oldest">Mais antigos</option>
            <option value="replies">Mais respondidos</option>
          </select>
          {active > 0 && (
            <button type="button" onClick={() => onChange({ ...DEFAULT_FILTERS, sort: filters.sort })} className="flex h-8 items-center gap-1 rounded-md px-2 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-800">
              <X className="h-3.5 w-3.5" /> Limpar filtros
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function AuthorSelect({ value, authors, onChange }: { value: string; authors: string[]; onChange: (v: string) => void }) {
  return (
    <select aria-label="Quem comentou" value={value} onChange={(e) => onChange(e.target.value)} className={selectClass}>
      <option value="">Todas as pessoas</option>
      {authors.map((a) => (
        <option key={a} value={a}>{a}</option>
      ))}
    </select>
  );
}
