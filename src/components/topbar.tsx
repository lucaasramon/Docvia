import Link from "next/link";
import { KeyRound, LogOut, Search } from "lucide-react";
import { logout } from "@/app/actions/auth";
import { Avatar } from "./ui/avatar";
import { Logo } from "./logo";
import { NotificationBell } from "./notification-bell";
import { USER_ROLES, type UserRole } from "@/lib/constants";
import type { CurrentUser } from "@/lib/auth";

export function Topbar({ user }: { user: CurrentUser }) {
  return (
    <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-4 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-8">
      <Link href="/" className="lg:hidden">
        <Logo />
      </Link>
      <form action="/search" className="relative max-w-md flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          name="q"
          placeholder="Buscar documentos, projetos, conteúdo..."
          className="h-9 w-full rounded-md bg-slate-100 pr-3 pl-9 text-sm placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
        />
      </form>
      <div className="ml-auto flex items-center gap-3">
        <NotificationBell />
        <details className="relative">
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md px-1.5 py-1 hover:bg-slate-100">
            <Avatar name={user.name} />
            <span className="hidden text-left sm:block">
              <span className="block text-sm leading-tight font-medium text-slate-800">{user.name}</span>
              <span className="block text-xs leading-tight text-slate-500">{USER_ROLES[user.role as UserRole] ?? user.role}</span>
            </span>
          </summary>
          <div className="absolute right-0 mt-2 w-56 rounded-lg bg-white p-1 shadow-lg ring-1 ring-slate-200">
            <p className="truncate px-3 py-2 text-xs text-slate-500">{user.email}</p>
            <Link href="/account" className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-100">
              <KeyRound className="h-4 w-4" /> Minha conta
            </Link>
            <form action={logout}>
              <button type="submit" className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-100">
                <LogOut className="h-4 w-4" /> Sair
              </button>
            </form>
          </div>
        </details>
      </div>
    </header>
  );
}
