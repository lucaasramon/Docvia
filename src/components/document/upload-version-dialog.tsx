"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Field, FormError, Input, Textarea } from "../ui/form";
import { BumpSelector } from "./bump-selector";

export function UploadVersionDialog({
  documentId,
  currentVersion,
  defaultOpen,
  needsApproval = false,
}: {
  documentId: string;
  currentVersion: { major: number; minor: number };
  defaultOpen?: boolean;
  /** Editor: o arquivo vai para aprovação do responsável em vez de virar versão na hora. */
  needsApproval?: boolean;
}) {
  const [open, setOpen] = useState(!!defaultOpen);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(undefined);
    setPending(true);
    const form = new FormData(e.currentTarget);
    form.set("mode", "version");
    form.set("documentId", documentId);
    const res = await fetch("/api/upload", { method: "POST", body: form });
    const json = await res.json().catch(() => ({ error: "Falha no envio." }));
    setPending(false);
    if (!res.ok) return setError(json.error);
    setOpen(false);
    if (json.pending) {
      toast.success("Arquivo enviado para aprovação do responsável pelo projeto.");
      router.replace(`/documents/${documentId}/changes/${json.requestId}`);
      return;
    }
    toast.success("Nova versão publicada.");
    router.replace(`/documents/${documentId}`);
    router.refresh();
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Upload className="h-4 w-4" /> Enviar nova versão
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Enviar nova versão" description={needsApproval ? "O arquivo vai para a aprovação do responsável pelo projeto. Só depois de aprovado ele vira a nova versão." : "O arquivo atual continua disponível no histórico."}>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Arquivo" htmlFor="file" hint="Máximo 50 MB">
            <Input id="file" name="file" type="file" required className="h-auto py-1.5" />
          </Field>
          <Field label="O que mudou?" htmlFor="changeSummary">
            <Textarea id="changeSummary" name="changeSummary" required minLength={3} rows={2} placeholder="Ex.: Atualização do cronograma após reunião de 10/12" />
          </Field>
          <BumpSelector current={currentVersion} />
          <FormError message={error} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={pending}>{pending ? "Enviando..." : needsApproval ? "Enviar para aprovação" : "Publicar versão"}</Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
