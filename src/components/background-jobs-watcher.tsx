"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { JOBS_EVENT, readWatchedJobs, unwatchJob } from "@/lib/background-jobs";

const POLL_MS = 6000;

/**
 * Acompanha, de qualquer tela, as gerações de BPMN pedidas neste navegador
 * e mostra um aviso com atalho quando cada uma termina.
 */
export function BackgroundJobsWatcher() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const check = async () => {
      const jobs = readWatchedJobs();
      for (const job of jobs) {
        // Na própria aba BPMN, o cartão de progresso já cuida disso.
        if (pathname === `/documents/${job.documentId}/bpmn`) continue;
        try {
          const res = await fetch(`/api/bpmn/${job.id}`, { cache: "no-store" });
          if (res.status === 404 || res.status === 401) {
            unwatchJob(job.id);
            continue;
          }
          if (!res.ok) continue;
          const s = (await res.json()) as { status: string; error: string | null };
          if (["NA_FILA", "PROCESSANDO"].includes(s.status)) continue;
          unwatchJob(job.id);
          const open = { label: "Abrir", onClick: () => router.push(`/documents/${job.documentId}/bpmn`) };
          if (s.status === "CONCLUIDO") toast.success(`Desenho BPMN pronto: ${job.label}`, { action: open, duration: 15000 });
          else if (s.status === "FALHOU") toast.error(`Não foi possível gerar o BPMN de ${job.label}`, { description: s.error ?? undefined, action: open, duration: 15000 });
        } catch {
          /* sem rede: tenta depois */
        }
      }
      if (!stop && readWatchedJobs().length) timer = setTimeout(check, POLL_MS);
    };

    const restart = () => {
      clearTimeout(timer);
      if (readWatchedJobs().length) timer = setTimeout(check, 1500);
    };
    restart();
    window.addEventListener(JOBS_EVENT, restart);
    window.addEventListener("storage", restart);
    return () => {
      stop = true;
      clearTimeout(timer);
      window.removeEventListener(JOBS_EVENT, restart);
      window.removeEventListener("storage", restart);
    };
  }, [pathname, router]);

  return null;
}
