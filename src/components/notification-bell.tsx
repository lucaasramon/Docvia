"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AtSign, Bell, CheckCheck, CircleCheck, CircleX, ClipboardCheck, FilePenLine, MessageCircleQuestion, PenLine, MessageSquare, Reply, Users, Workflow } from "lucide-react";
import { markAllNotificationsRead, markNotificationRead } from "@/app/actions/notifications";
import { cn, formatDateTime, timeAgo } from "@/lib/utils";

type Item = { id: string; type: string; title: string; body: string | null; link: string; read: boolean; createdAt: string; actor: string | null };

const ICONS: Record<string, React.ReactNode> = {
  COMMENT: <MessageSquare className="h-4 w-4" />,
  REPLY: <Reply className="h-4 w-4" />,
  MENTION: <AtSign className="h-4 w-4" />,
  REVIEW_REQUESTED: <ClipboardCheck className="h-4 w-4" />,
  STATUS_CHANGED: <CircleCheck className="h-4 w-4" />,
  SHARE_QUESTION: <MessageCircleQuestion className="h-4 w-4" />,
  MEETING: <Users className="h-4 w-4" />,
  CHANGE_REQUESTED: <FilePenLine className="h-4 w-4" />,
  CHANGE_APPROVED: <CircleCheck className="h-4 w-4" />,
  CHANGE_REJECTED: <CircleX className="h-4 w-4" />,
  SIGNATURE: <PenLine className="h-4 w-4" />,
  BPMN: <Workflow className="h-4 w-4" />,
};

const POLL_MS = 60_000;

/** Sino com os avisos da pessoa: comentários, respostas, menções, pedidos de revisão e mudanças de status. */
export function NotificationBell() {
  const router = useRouter();
  const [data, setData] = useState<{ unread: number; items: Item[] }>({ unread: 0, items: [] });
  const detailsRef = useRef<HTMLDetailsElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } catch {
      /* sem rede: tenta de novo no próximo ciclo */
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(() => document.visibilityState === "visible" && load(), POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load]);

  async function open(item: Item) {
    detailsRef.current?.removeAttribute("open");
    if (!item.read) {
      setData((d) => ({ unread: Math.max(0, d.unread - 1), items: d.items.map((i) => (i.id === item.id ? { ...i, read: true } : i)) }));
      await markNotificationRead(item.id);
    }
    router.push(item.link);
  }

  return (
    <details ref={detailsRef} className="relative" onToggle={(e) => e.currentTarget.open && load()}>
      <summary
        className="relative flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 [&::-webkit-details-marker]:hidden"
        title="Notificações"
        aria-label={`Notificações${data.unread ? ` (${data.unread} não lidas)` : ""}`}
      >
        <Bell className="h-5 w-5" />
        {data.unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
            {data.unread > 9 ? "9+" : data.unread}
          </span>
        )}
      </summary>
      <div className="absolute right-0 z-30 mt-2 w-96 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg bg-white shadow-lg ring-1 ring-slate-200">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
          <p className="text-sm font-semibold text-slate-900">Notificações</p>
          {data.unread > 0 && (
            <button
              type="button"
              onClick={async () => {
                setData((d) => ({ unread: 0, items: d.items.map((i) => ({ ...i, read: true })) }));
                await markAllNotificationsRead();
              }}
              className="flex items-center gap-1 text-xs text-brand-600 hover:underline"
            >
              <CheckCheck className="h-3.5 w-3.5" /> Marcar todas como lidas
            </button>
          )}
        </div>
        {data.items.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500">
            Nada por aqui ainda. Você será avisado quando comentarem nos seus documentos, responderem você, mencionarem seu @nome ou pedirem sua revisão.
          </p>
        ) : (
          <ul className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
            {data.items.map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => open(n)} className={cn("flex w-full gap-3 px-4 py-3 text-left hover:bg-slate-50", !n.read && "bg-brand-50/50")}>
                  <span className={cn("mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full", n.read ? "bg-slate-100 text-slate-500" : "bg-brand-100 text-brand-700")}>
                    {ICONS[n.type] ?? <Bell className="h-4 w-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-sm", n.read ? "text-slate-600" : "font-medium text-slate-900")}>{n.title}</span>
                    {n.body && <span className="mt-0.5 line-clamp-2 block text-xs text-slate-500">{n.body}</span>}
                    <span className="mt-0.5 block text-[11px] text-slate-400" title={formatDateTime(n.createdAt)}>{timeAgo(n.createdAt)}</span>
                  </span>
                  {!n.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand-600" aria-label="não lida" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
