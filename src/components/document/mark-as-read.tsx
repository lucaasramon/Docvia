"use client";

import { useEffect } from "react";
import { markAsRead } from "@/app/actions/reads";

/** Marca o documento como lido quando a página é de fato aberta (não conta pré-carregamentos de links). */
export function MarkAsRead({ documentId, versionId }: { documentId: string; versionId: string }) {
  useEffect(() => {
    void markAsRead(documentId, versionId);
  }, [documentId, versionId]);
  return null;
}
