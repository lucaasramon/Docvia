"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { changeDocumentStatus } from "@/app/actions/documents";
import { DOCUMENT_STATUS, type DocumentStatus } from "@/lib/constants";
import { Select } from "../ui/form";
import { StatusBadge } from "../ui/badge";

export function StatusControl({
  documentId,
  status,
  canEdit,
  canManage,
}: {
  documentId: string;
  status: string;
  canEdit: boolean;
  canManage: boolean;
}) {
  const [pending, startTransition] = useTransition();
  if (!canEdit) return <StatusBadge status={status} />; // sem edição (ou plano sem fluxo de aprovação): só mostra o status
  const managerOnly: DocumentStatus[] = ["APROVADO", "OBSOLETO"];
  const locked = status === "APROVADO" && !canManage;
  return (
    <Select
      value={status}
      disabled={pending || locked}
      className="h-8 w-40 text-xs"
      title={locked ? "Apenas o responsável pelo projeto altera documentos aprovados" : undefined}
      onChange={(e) =>
        startTransition(async () => {
          const r = await changeDocumentStatus(documentId, e.target.value);
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        })
      }
    >
      {Object.entries(DOCUMENT_STATUS).map(([k, v]) => (
        <option key={k} value={k} disabled={!canManage && managerOnly.includes(k as DocumentStatus)}>
          {v.label}
          {!canManage && managerOnly.includes(k as DocumentStatus) ? " (responsável)" : ""}
        </option>
      ))}
    </Select>
  );
}
