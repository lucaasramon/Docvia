import { cn } from "@/lib/utils";

/** Azul institucional da marca Sistema Fiep (tirado do logo oficial). */
const FIEP_NAVY = "#192a6b";

/**
 * Logo "Sistema Fiep" (duas linhas, alinhadas à direita, como na marca) + "Docs".
 * `dark`: versão para fundo escuro (tela de login).
 */
export function Logo({ className, dark }: { className?: string; dark?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span
        role="img"
        aria-label="Sistema Fiep"
        className="flex flex-col items-end text-[14px] leading-[0.95] font-extrabold tracking-[-0.02em] select-none"
        style={{ fontFamily: "Arial, Helvetica, sans-serif", color: dark ? "#ffffff" : FIEP_NAVY }}
      >
        <span aria-hidden>Sistema</span>
        <span aria-hidden>Fiep</span>
      </span>
      <span aria-hidden className={cn("h-7 w-px", dark ? "bg-white/30" : "bg-slate-300")} />
      <span className={cn("text-[15px] font-semibold tracking-tight", dark ? "text-brand-200" : "text-brand-600")}>Docs</span>
    </span>
  );
}
