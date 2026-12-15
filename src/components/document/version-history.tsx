import Link from "next/link";
import { GitCompare, Paperclip } from "lucide-react";
import { cn, formatBytes, formatDateTime, timeAgo, versionLabel } from "@/lib/utils";
import { Avatar } from "../ui/avatar";

type Version = {
  id: string;
  major: number;
  minor: number;
  changeSummary: string;
  createdAt: Date;
  fileName: string | null;
  fileSize: number | null;
  createdBy: { name: string };
};

export function VersionHistory({ documentId, versions, activeId }: { documentId: string; versions: Version[]; activeId?: string }) {
  const latestId = versions[0]?.id;
  return (
    <ol className="relative px-4 py-3">
      {versions.map((v, i) => {
        const active = v.id === activeId;
        const prev = versions[i + 1];
        return (
          <li key={v.id} className="relative pb-4 pl-6 last:pb-0">
            {i < versions.length - 1 && <span className="absolute top-3 bottom-0 left-[7px] w-px bg-slate-200" />}
            <span
              className={cn(
                "absolute top-1 left-0 h-[15px] w-[15px] rounded-full border-2 bg-white",
                v.id === latestId ? "border-brand-600 bg-brand-600" : active ? "border-brand-600" : "border-slate-300",
              )}
            />
            <div className={cn("rounded-md px-2 py-1", active && "bg-brand-50 ring-1 ring-brand-200")}>
              <div className="flex items-center gap-2">
                <Link
                  href={v.id === latestId ? `/documents/${documentId}` : `/documents/${documentId}/versions/${v.id}`}
                  className="font-mono text-xs font-semibold text-brand-700 hover:underline"
                >
                  {versionLabel(v)}
                </Link>
                {v.id === latestId && <span className="rounded bg-brand-600 px-1.5 text-[10px] font-medium text-white">atual</span>}
                {prev && (
                  <Link
                    href={`/documents/${documentId}/compare?from=${prev.id}&to=${v.id}`}
                    title={`Comparar com ${versionLabel(prev)}`}
                    className="ml-auto text-slate-400 hover:text-brand-600"
                  >
                    <GitCompare className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
              <p className="mt-0.5 text-sm text-slate-700">{v.changeSummary}</p>
              {v.fileName && (
                <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
                  <Paperclip className="h-3 w-3" /> {v.fileName} · {formatBytes(v.fileSize)}
                </p>
              )}
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                <Avatar name={v.createdBy.name} className="h-4 w-4 text-[8px]" />
                {v.createdBy.name} · <span title={formatDateTime(v.createdAt)}>{timeAgo(v.createdAt)}</span>
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
