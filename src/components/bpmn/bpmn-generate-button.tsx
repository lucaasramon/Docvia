"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, RefreshCw, Sparkles } from "lucide-react";
import { startBpmnGeneration } from "@/app/actions/bpmn";
import { watchJob } from "@/lib/background-jobs";
import { Button } from "@/components/ui/button";

/** Pede o desenho à IA. A geração segue no servidor; a pessoa pode sair da tela. */
export function BpmnGenerateButton({
  documentId,
  documentLabel,
  again = false,
  size = "md",
}: {
  documentId: string;
  documentLabel: string;
  again?: boolean;
  size?: "md" | "lg";
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <Button
      size={size}
      variant={again ? "secondary" : "primary"}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await startBpmnGeneration(documentId);
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          if (res.data) watchJob({ id: res.data.diagramId, documentId, label: documentLabel });
          toast.success(res.message ?? "Gerando o desenho.");
          router.refresh();
        })
      }
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : again ? <RefreshCw className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
      {again ? "Gerar de novo" : "Gerar desenho com IA"}
    </Button>
  );
}
