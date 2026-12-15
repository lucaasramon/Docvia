"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, Copy, Send } from "lucide-react";
import { toast } from "sonner";
import { cancelSignatureRequest, resendSignatureEmail } from "@/app/actions/signatures";
import { Button } from "../ui/button";

/** Copiar o link pessoal de assinatura e reenviar o e-mail (lembrete). */
export function SignerActions({ signerId, url, canResend }: { signerId: string; url?: string; canResend: boolean }) {
  const [busy, start] = useTransition();
  return (
    <div className="flex gap-1.5">
      {url && (
        <Button
          size="sm"
          variant="secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              toast.success("Link de assinatura copiado. Ele é pessoal: envie só para esta pessoa.");
            } catch {
              window.prompt("Copie o link:", url);
            }
          }}
        >
          <Copy className="h-3.5 w-3.5" /> Copiar link
        </Button>
      )}
      {canResend && (
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={() =>
            start(async () => {
              const r = await resendSignatureEmail(signerId);
              if (!r.ok) return void toast.error(r.error);
              if (r.data?.emailStatus === "ENVIADO") toast.success(r.message);
              else toast.warning(r.message);
            })
          }
        >
          <Send className="h-3.5 w-3.5" /> {busy ? "Enviando..." : "Reenviar e-mail"}
        </Button>
      )}
    </div>
  );
}

export function CancelRequestButton({ requestId }: { requestId: string }) {
  const [busy, start] = useTransition();
  const router = useRouter();
  return (
    <Button
      size="sm"
      variant="ghost"
      className="text-slate-500 hover:text-rose-600"
      disabled={busy}
      onClick={() => {
        if (!confirm("Cancelar este pedido de assinatura? Quem ainda não assinou não poderá mais assinar.")) return;
        start(async () => {
          const r = await cancelSignatureRequest(requestId);
          if (!r.ok) return void toast.error(r.error);
          toast.success(r.message);
          router.refresh();
        });
      }}
    >
      <Ban className="h-3.5 w-3.5" /> Cancelar
    </Button>
  );
}
