"use client";

import { useState, useTransition } from "react";
import { CornerDownRight, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { replyToComment, type CommentReply } from "@/app/actions/documents";
import { formatDateTime, timeAgo } from "@/lib/utils";
import { Avatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Textarea } from "../ui/form";

/** Respostas de um comentário + campo para responder. Usado no editor e na página do documento. */
export function CommentReplies({
  commentId,
  replies,
  onReplied,
  compact,
}: {
  commentId: string;
  replies: CommentReply[];
  onReplied: (reply: CommentReply) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [pending, startTransition] = useTransition();

  function send() {
    if (!body.trim()) return;
    startTransition(async () => {
      const r = await replyToComment({ commentId, body });
      if (!r.ok || !r.data) return void toast.error(r.ok ? "Não foi possível responder." : r.error);
      onReplied(r.data);
      setBody("");
      setOpen(false);
    });
  }

  return (
    <div onClick={(e) => e.stopPropagation()}>
      {replies.length > 0 && (
        <ul className="mt-2 space-y-2 border-l-2 border-slate-100 pl-3">
          {replies.map((r) => (
            <li key={r.id} className="flex gap-2">
              <Avatar name={r.author} className="h-5 w-5 text-[9px]" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-slate-500">
                  <span className="font-medium text-slate-800">{r.author}</span> · <span title={formatDateTime(r.createdAt)}>{timeAgo(r.createdAt)}</span>
                </p>
                <p className="text-sm whitespace-pre-wrap text-slate-700">{r.body}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {open ? (
        <div className="mt-2 space-y-2">
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={2}
            autoFocus
            placeholder="Escreva a resposta... (use @Nome para avisar alguém)"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                send();
              }
              if (e.key === "Escape") setOpen(false);
            }}
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button size="sm" onClick={send} disabled={pending || !body.trim()}>
              {pending ? "Enviando..." : "Responder"}
            </Button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className={`mt-2 flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline ${compact ? "" : ""}`}>
          <CornerDownRight className="h-3.5 w-3.5" /> Responder
        </button>
      )}
    </div>
  );
}

/** Selo que identifica uma sugestão feita pela IA. */
export function AiBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700" title="Sugestão gerada pela IA a pedido desta pessoa">
      <Sparkles className="h-3 w-3" /> IA
    </span>
  );
}
