"use client";

import { useTransition } from "react";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { restoreVersion } from "@/app/actions/documents";
import { Button } from "../ui/button";

export function RestoreButton({
  versionId,
  label,
  size = "md",
  needsApproval = false,
}: {
  versionId: string;
  label: string;
  size?: "sm" | "md";
  /** Editor: a restauração vira uma proposta que o responsável precisa aprovar. */
  needsApproval?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="secondary"
      size={size}
      disabled={pending}
      onClick={() => {
        const message = needsApproval
          ? `Pedir para restaurar a ${label}? O responsável pelo projeto recebe o pedido e, se aprovar, é criada uma nova versão com este conteúdo.`
          : `Restaurar a ${label}? Será criada uma nova versão com este conteúdo; nada será apagado.`;
        if (!confirm(message)) return;
        startTransition(async () => {
          const r = await restoreVersion(versionId);
          if (r && !r.ok) toast.error(r.error);
        });
      }}
    >
      <RotateCcw className="h-4 w-4" /> {pending ? "Restaurando..." : "Restaurar esta versão"}
    </Button>
  );
}
