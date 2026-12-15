"use client";

import { useState } from "react";
import { ChevronDown, Download, FileText, FileType } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonClass } from "../ui/button";

const MENU_WIDTH = 224; // w-56

/**
 * Botão "Exportar" que pergunta o formato (PDF ou Word) antes de baixar.
 * `compact` mostra só o ícone — usado na tabela de documentos. Nesse caso o menu usa
 * posição fixa para não ser cortado pelo contêiner com rolagem horizontal da tabela.
 */
export function ExportMenu({ documentId, versionId, compact }: { documentId: string; versionId?: string; compact?: boolean }) {
  const [fixedPos, setFixedPos] = useState<{ top: number; left: number } | null>(null);
  const href = (format: "pdf" | "docx") => {
    const params = new URLSearchParams({ format });
    if (versionId) params.set("version", versionId);
    return `/api/documents/${documentId}/export?${params}`;
  };
  const close = (e: React.MouseEvent<HTMLElement>) => (e.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open");

  return (
    <details
      className="relative"
      onToggle={(e) => {
        if (!compact || !e.currentTarget.open) return;
        const r = e.currentTarget.getBoundingClientRect();
        setFixedPos({ top: r.bottom + 4, left: Math.max(8, r.right - MENU_WIDTH) });
      }}
    >
      <summary className="list-none [&::-webkit-details-marker]:hidden" title="Exportar" aria-label="Exportar">
        {compact ? (
          <span className="inline-flex cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-brand-700 hover:shadow-sm hover:ring-1 hover:ring-slate-200">
            <Download className="h-4 w-4" />
          </span>
        ) : (
          <span className={cn(buttonClass("secondary"), "cursor-pointer")}>
            <Download className="h-4 w-4" /> Exportar <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          </span>
        )}
      </summary>
      <div
        className={cn("z-30 w-56 rounded-lg bg-white p-1 text-left shadow-lg ring-1 ring-slate-200", compact ? "fixed" : "absolute right-0 mt-1")}
        style={compact && fixedPos ? fixedPos : undefined}
      >
        <p className="px-3 pt-1.5 pb-1 text-xs font-medium text-slate-500">Exportar como</p>
        <a href={href("pdf")} download onClick={close} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-100">
          <FileText className="h-4 w-4 text-rose-600" /> PDF (.pdf)
        </a>
        <a href={href("docx")} download onClick={close} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-100">
          <FileType className="h-4 w-4 text-blue-600" /> Word (.docx)
        </a>
      </div>
    </details>
  );
}
