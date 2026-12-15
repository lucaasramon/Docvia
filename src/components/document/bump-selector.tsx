"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** Escolha entre alteração menor (1.0 → 1.1) e maior (1.1 → 2.0). */
export function BumpSelector({
  current,
  value,
  onChange,
}: {
  current: { major: number; minor: number };
  value?: "minor" | "major";
  onChange?: (v: "minor" | "major") => void;
}) {
  const [internal, setInternal] = useState<"minor" | "major">("minor");
  const selected = value ?? internal;
  const set = (v: "minor" | "major") => (onChange ? onChange(v) : setInternal(v));
  const options = [
    { key: "minor" as const, title: "Alteração menor", desc: "Correções, ajustes de texto", label: `v${current.major}.${current.minor + 1}` },
    { key: "major" as const, title: "Alteração maior", desc: "Mudança de escopo/estrutura", label: `v${current.major + 1}.0` },
  ];
  return (
    <div>
      <input type="hidden" name="bump" value={selected} />
      <p className="mb-1.5 text-sm font-medium text-slate-700">Tipo de versão</p>
      <div className="grid grid-cols-2 gap-2">
        {options.map((o) => (
          <button
            key={o.key}
            type="button"
            onClick={() => set(o.key)}
            className={cn("rounded-lg p-3 text-left ring-1", selected === o.key ? "bg-brand-50 ring-2 ring-brand-500" : "ring-slate-200 hover:bg-slate-50")}
          >
            <span className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-900">{o.title}</span>
              <span className="font-mono text-xs font-semibold text-brand-700">{o.label}</span>
            </span>
            <span className="text-xs text-slate-500">{o.desc}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
