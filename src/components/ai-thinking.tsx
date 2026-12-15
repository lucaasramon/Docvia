"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Sinal de "a IA está trabalhando": ícone pulsando, pontinhos animados, mensagens que se
 * alternam e o tempo decorrido (o Gemini pode pensar vários segundos antes da primeira palavra).
 */
export function AiThinking({
  messages,
  skeleton = false,
  className,
}: {
  /** Mensagens que se alternam a cada poucos segundos. */
  messages: string[];
  /** Mostra linhas "fantasma" simulando o texto que vai chegar. */
  skeleton?: boolean;
  className?: string;
}) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const message = messages[Math.floor(seconds / 4) % messages.length];

  return (
    <div className={cn("space-y-3", className)} role="status" aria-live="polite">
      <div className="flex items-center gap-3">
        <span className="relative flex h-8 w-8 shrink-0 items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-violet-300 opacity-40" />
          <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-brand-600 text-white shadow">
            <Sparkles className="h-4 w-4 animate-pulse" />
          </span>
        </span>
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-sm font-medium text-violet-800">
            {message}
            <Dots />
          </p>
          <p className="text-xs text-slate-500">
            {seconds < 5 ? "Isso costuma levar alguns segundos." : `${seconds}s — textos maiores demoram um pouco mais.`}
          </p>
        </div>
      </div>
      {skeleton && (
        <div className="space-y-2" aria-hidden>
          {["w-11/12", "w-full", "w-4/5", "w-2/3"].map((w) => (
            <div key={w} className={cn("h-3 animate-pulse rounded bg-gradient-to-r from-violet-100 via-slate-100 to-violet-100", w)} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Três pontinhos pulando. */
export function Dots({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-end gap-0.5", className)} aria-hidden>
      {[0, 150, 300].map((delay) => (
        <span key={delay} className="h-1 w-1 animate-bounce rounded-full bg-current" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </span>
  );
}

/** Indicação discreta de que o texto ainda está chegando. */
export function AiStillWriting({ label = "A IA ainda está escrevendo" }: { label?: string }) {
  return (
    <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-violet-700" role="status">
      <Sparkles className="h-3.5 w-3.5 animate-pulse" /> {label}
      <Dots />
    </p>
  );
}
