"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Link as LinkIcon } from "lucide-react";
import { toast } from "sonner";

/**
 * Links fixos do documento: nunca mudam e sempre levam à versão mais recente.
 * (O domínio vem do navegador, então funciona em qualquer endereço onde o sistema estiver.)
 */
export function PermanentLinks({ links }: { links: { label: string; hint: string; path: string }[] }) {
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  // O endereço do site só existe no navegador.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setOrigin(window.location.origin), []);

  return (
    <ul className="space-y-2 px-5 py-4">
      {links.map((l) => {
        const url = `${origin}${l.path}`;
        return (
          <li key={l.path}>
            <p className="text-xs font-medium text-slate-700">{l.label}</p>
            <div className="mt-1 flex items-center gap-1.5 rounded-md bg-slate-50 p-1 ring-1 ring-slate-200">
              <LinkIcon className="ml-1 h-3.5 w-3.5 shrink-0 text-slate-400" />
              <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label={l.label} className="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-slate-600 outline-none" />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(url);
                    setCopied(l.path);
                    toast.success("Link fixo copiado.");
                    setTimeout(() => setCopied(null), 2000);
                  } catch {
                    toast.error("Não foi possível copiar. Selecione o link e use Ctrl+C.");
                  }
                }}
                className="flex shrink-0 items-center gap-1 rounded bg-white px-2 py-1 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
              >
                {copied === l.path ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                {copied === l.path ? "Copiado" : "Copiar"}
              </button>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">{l.hint}</p>
          </li>
        );
      })}
    </ul>
  );
}
