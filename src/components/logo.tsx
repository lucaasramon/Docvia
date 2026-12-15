import { cn } from "@/lib/utils";

/** Logo da Docvia (wordmark). `dark`: versão para fundo escuro (tela de login). */
export function Logo({ className, dark }: { className?: string; dark?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span
        role="img"
        aria-label="Docvia"
        className={cn("text-[20px] leading-none font-extrabold tracking-[-0.03em] select-none", dark ? "text-white" : "text-brand-600")}
        style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
      >
        Docvia
      </span>
    </span>
  );
}
