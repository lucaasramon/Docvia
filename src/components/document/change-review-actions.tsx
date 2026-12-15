"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { approveChange, cancelChange, rejectChange } from "@/app/actions/changes";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Field, FormError, Textarea } from "../ui/form";

/** Ações sobre uma proposta pendente: o responsável aprova/recusa; quem enviou pode cancelar. */
export function ChangeReviewActions({
  requestId,
  documentId,
  canReview,
  isAuthor,
  stale,
  authorName,
}: {
  requestId: string;
  documentId: string;
  canReview: boolean;
  isAuthor: boolean;
  /** O documento mudou depois da proposta: aprovar apagaria as mudanças mais novas. */
  stale: boolean;
  authorName: string;
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [dialog, setDialog] = useState<"approve" | "reject" | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();

  function close() {
    setDialog(null);
    setNote("");
    setError(undefined);
  }

  function submit() {
    setError(undefined);
    start(async () => {
      const r = dialog === "approve" ? await approveChange(requestId, note) : await rejectChange(requestId, note);
      if (!r.ok) return setError(r.error);
      toast.success(r.message);
      close();
      router.push(dialog === "approve" ? `/documents/${documentId}` : `/documents/${documentId}/changes/${requestId}`);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canReview && (
        <>
          <Button variant="secondary" onClick={() => setDialog("reject")} disabled={busy}>
            <X className="h-4 w-4" /> Recusar
          </Button>
          <Button onClick={() => setDialog("approve")} disabled={busy || stale} title={stale ? "O documento mudou depois desta proposta" : undefined}>
            <Check className="h-4 w-4" /> Aprovar alteração
          </Button>
        </>
      )}
      {isAuthor && !canReview && (
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => {
            if (!confirm("Cancelar esta proposta? O responsável não vai mais precisar analisá-la.")) return;
            start(async () => {
              const r = await cancelChange(requestId);
              if (!r.ok) return void toast.error(r.error);
              toast.success(r.message);
              router.push(`/documents/${documentId}`);
              router.refresh();
            });
          }}
        >
          <Undo2 className="h-4 w-4" /> Cancelar minha proposta
        </Button>
      )}

      <Dialog
        open={dialog !== null}
        onClose={close}
        title={dialog === "approve" ? "Aprovar alteração" : "Recusar alteração"}
        description={
          dialog === "approve"
            ? `A alteração de ${authorName} vira a nova versão do documento. A versão atual continua no histórico.`
            : `${authorName} recebe um aviso com o motivo e pode corrigir e enviar de novo.`
        }
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Field
            label={dialog === "approve" ? "Mensagem para quem editou (opcional)" : "Motivo da recusa"}
            htmlFor="review-note"
          >
            <Textarea
              id="review-note"
              rows={3}
              autoFocus
              value={note}
              onChange={(e) => setNote(e.target.value)}
              required={dialog === "reject"}
              minLength={dialog === "reject" ? 3 : undefined}
              placeholder={dialog === "approve" ? "Ex.: Ótimo, obrigado pela atualização!" : "Ex.: O prazo de 1 segundo ainda não foi acordado com o cliente."}
            />
          </Field>
          <FormError message={error} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close}>Voltar</Button>
            <Button type="submit" variant={dialog === "reject" ? "danger" : "primary"} disabled={busy || (dialog === "reject" && note.trim().length < 3)}>
              {busy ? "Salvando..." : dialog === "approve" ? "Aprovar" : "Recusar"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
