"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function ProjectTabs({ projectId, canManage }: { projectId: string; canManage: boolean }) {
  const pathname = usePathname();
  const base = `/projects/${projectId}`;
  const tabs = [
    { href: base, label: "Documentos" },
    { href: `${base}/members`, label: "Membros" },
    { href: `${base}/activity`, label: "Atividade" },
    ...(canManage ? [{ href: `${base}/settings`, label: "Configurações" }] : []),
  ];
  return (
    <div className="mb-6 flex gap-6 border-b border-slate-200">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={cn(
            "-mb-px border-b-2 pb-2.5 text-sm font-medium",
            pathname === t.href ? "border-brand-600 text-brand-700" : "border-transparent text-slate-500 hover:text-slate-800",
          )}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}
