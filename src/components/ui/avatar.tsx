import { cn, initials } from "@/lib/utils";

const palette = ["bg-brand-600", "bg-emerald-600", "bg-amber-600", "bg-violet-600", "bg-rose-600", "bg-cyan-700"];

export function Avatar({ name, className }: { name: string; className?: string }) {
  const color = palette[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % palette.length];
  return (
    <span
      title={name}
      className={cn(
        "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white",
        color,
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
