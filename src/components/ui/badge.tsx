import { cn } from "@/lib/utils";
import { DOCUMENT_STATUS, type DocumentStatus } from "@/lib/constants";

export function Badge({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-slate-700 ring-1 ring-inset ring-slate-200",
        className,
      )}
      {...props}
    />
  );
}

export function StatusBadge({ status }: { status: string }) {
  const s = DOCUMENT_STATUS[status as DocumentStatus] ?? DOCUMENT_STATUS.RASCUNHO;
  return <Badge className={s.className}>{s.label}</Badge>;
}
