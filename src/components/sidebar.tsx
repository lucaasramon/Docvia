"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, FolderKanban, Gauge, LayoutDashboard, LayoutTemplate, Mail, Search, Star, Users } from "lucide-react";
import { Logo } from "./logo";
import { cn } from "@/lib/utils";
import type { CurrentUser } from "@/lib/auth";

type ProjectLink = { id: string; name: string; code: string };

export function Sidebar({ user, favorites, projects }: { user: CurrentUser; favorites: ProjectLink[]; projects: ProjectLink[] }) {
  const pathname = usePathname();
  const nav = [
    { href: "/", label: "Início", icon: LayoutDashboard, exact: true },
    { href: "/projects", label: "Projetos", icon: FolderKanban },
    { href: "/templates", label: "Modelos", icon: LayoutTemplate },
    { href: "/search", label: "Buscar documentos", icon: Search },
    { href: "/activity", label: "Atividade recente", icon: Activity },
    ...(user.role === "ADMIN"
      ? [
          { href: "/admin/users", label: "Usuários", icon: Users },
          { href: "/admin/emails", label: "E-mails enviados", icon: Mail },
          { href: "/admin/plan", label: "Meu plano", icon: Gauge },
        ]
      : []),
  ];
  const isActive = (href: string, exact?: boolean) => (exact ? pathname === href : pathname.startsWith(href));

  return (
    <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
      <div className="flex h-14 items-center border-b border-slate-200 px-5">
        <Link href="/">
          <Logo />
        </Link>
      </div>
      <nav className="flex-1 space-y-6 overflow-y-auto p-3">
        <ul className="space-y-0.5">
          {nav.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium",
                  isActive(item.href, item.exact) ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
        <ProjectGroup title="Favoritos" icon={<Star className="h-3 w-3" />} items={favorites} pathname={pathname} empty="Marque projetos com ★" />
        <ProjectGroup title="Meus projetos" items={projects} pathname={pathname} empty="Você ainda não participa de projetos." />
      </nav>
      <div className="border-t border-slate-200 p-4 text-xs text-slate-400">Docvia</div>
    </aside>
  );
}

function ProjectGroup({
  title,
  icon,
  items,
  pathname,
  empty,
}: {
  title: string;
  icon?: React.ReactNode;
  items: ProjectLink[];
  pathname: string;
  empty: string;
}) {
  return (
    <div>
      <p className="mb-1 flex items-center gap-1 px-2.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
        {icon}
        {title}
      </p>
      {items.length === 0 ? (
        <p className="px-2.5 py-1 text-xs text-slate-400">{empty}</p>
      ) : (
        <ul className="space-y-0.5">
          {items.map((p) => (
            <li key={p.id}>
              <Link
                href={`/projects/${p.id}`}
                className={cn(
                  "block truncate rounded-md px-2.5 py-1.5 text-sm",
                  pathname.startsWith(`/projects/${p.id}`) ? "bg-slate-100 font-medium text-slate-900" : "text-slate-600 hover:bg-slate-50",
                )}
                title={p.name}
              >
                {p.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
