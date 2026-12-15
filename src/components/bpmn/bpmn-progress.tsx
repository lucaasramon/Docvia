"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Coffee, Loader2, Square } from "lucide-react";
import { cancelBpmnGeneration } from "@/app/actions/bpmn";
import { unwatchJob, watchJob } from "@/lib/background-jobs";
import { Button } from "@/components/ui/button";

type Status = { status: string; progress: number; stepLabel: string; totalParts: number; doneParts: number; startedAt: string };

const POLL_MS = 2500;

function elapsed(fromIso: string, now: number) {
  const s = Math.max(0, Math.round((now - new Date(fromIso).getTime()) / 1000));
  const m = Math.floor(s / 60);
  return m ? `${m} min ${String(s % 60).padStart(2, "0")} s` : `${s} s`;
}

/** Andamento da geração: atualiza sozinho e recarrega a tela quando termina. */
export function BpmnProgress({
  diagramId,
  documentId,
  documentLabel,
  initial,
  canCancel,
}: {
  diagramId: string;
  documentId: string;
  documentLabel: string;
  initial: Status;
  canCancel: boolean;
}) {
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [now, setNow] = useState(() => Date.now());
  const [cancelling, startCancel] = useTransition();

  useEffect(() => {
    watchJob({ id: diagramId, documentId, label: documentLabel });
  }, [diagramId, documentId, documentLabel]);

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      setNow(Date.now());
      try {
        const res = await fetch(`/api/bpmn/${diagramId}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as Status;
        if (stop) return;
        setS(data);
        if (!["NA_FILA", "PROCESSANDO"].includes(data.status)) {
          stop = true;
          unwatchJob(diagramId);
          router.refresh();
        }
      } catch {
        /* sem rede: tenta no próximo ciclo */
      }
    };
    const timer = setInterval(() => !stop && tick(), POLL_MS);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      stop = true;
      clearInterval(timer);
      clearInterval(clock);
    };
  }, [diagramId, router]);

  const pct = Math.max(3, Math.min(100, s.progress));
  const singleCall = s.totalParts <= 1;

  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-700 via-brand-600 to-violet-700 p-6 text-white shadow-lg">
      <svg className="bpmn-progress-art pointer-events-none absolute top-1/2 right-6 hidden h-28 -translate-y-1/2 opacity-30 md:block" viewBox="0 0 320 110" fill="none" aria-hidden>
        <circle cx="18" cy="55" r="12" stroke="white" strokeWidth="2.5" />
        <path d="M30 55 H62" stroke="white" strokeWidth="2" className="flow" />
        <rect x="62" y="35" width="70" height="40" rx="8" stroke="white" strokeWidth="2" />
        <path d="M132 55 H158" stroke="white" strokeWidth="2" className="flow" />
        <path d="M178 35 L198 55 L178 75 L158 55 Z" stroke="white" strokeWidth="2" />
        <path d="M178 35 V18 H222" stroke="white" strokeWidth="2" className="flow" />
        <path d="M178 75 V92 H222" stroke="white" strokeWidth="2" className="flow" />
        <rect x="222" y="2" width="62" height="32" rx="8" stroke="white" strokeWidth="2" />
        <rect x="222" y="76" width="62" height="32" rx="8" stroke="white" strokeWidth="2" />
        <circle cx="304" cy="55" r="12" stroke="white" strokeWidth="4" />
        <path d="M284 18 H304 V43 M284 92 H304 V67" stroke="white" strokeWidth="2" className="flow" />
      </svg>

      <div className="relative max-w-2xl">
        <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-white/70 uppercase">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> A IA está desenhando o processo
        </p>
        <h2 className="mt-2 text-xl font-semibold">{s.stepLabel}</h2>
        <p className="mt-1 text-sm text-white/80">
          {singleCall
            ? "Lendo o documento inteiro de uma vez. Isso costuma levar de 1 a 4 minutos."
            : `Documento grande: lido em ${s.totalParts} partes, ${s.doneParts} já analisada(s). Depois a IA junta tudo num desenho só.`}
        </p>

        <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-white/20">
          <div className="bpmn-progress-bar h-full rounded-full bg-white transition-[width] duration-700" style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-white/75">
          <span>{pct}%</span>
          <span>tempo decorrido: {elapsed(s.startedAt, now)}</span>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <p className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm">
            <Coffee className="h-4 w-4 shrink-0" />
            Pode sair desta tela e continuar trabalhando: avisamos no sino quando ficar pronto.
          </p>
          {canCancel && (
            <Button
              size="sm"
              variant="ghost"
              className="text-white/80 hover:bg-white/10 hover:text-white"
              disabled={cancelling}
              onClick={() =>
                startCancel(async () => {
                  if (!confirm("Cancelar a geração do desenho?")) return;
                  const res = await cancelBpmnGeneration(diagramId);
                  if (!res.ok) toast.error(res.error);
                  else {
                    unwatchJob(diagramId);
                    toast.success(res.message ?? "Cancelado.");
                    router.refresh();
                  }
                })
              }
            >
              <Square className="h-3.5 w-3.5" /> Cancelar
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
