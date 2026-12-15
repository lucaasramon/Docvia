import Link from "next/link";
import { AUDIT_LABELS } from "@/lib/constants";
import { formatDateTime, timeAgo } from "@/lib/utils";
import { Avatar } from "./ui/avatar";

export type ActivityItem = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string | null;
  createdAt: Date;
  user: { name: string };
  project?: { id: string; name: string } | null;
};

function parse(details: string | null): Record<string, string> {
  try {
    return details ? JSON.parse(details) : {};
  } catch {
    return {};
  }
}

export function ActivityFeed({ items, showProject }: { items: ActivityItem[]; showProject?: boolean }) {
  if (items.length === 0) return <p className="px-5 py-8 text-center text-sm text-slate-500">Nenhuma atividade registrada.</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((item) => {
        const d = parse(item.details);
        return (
          <li key={item.id} className="flex gap-3 px-5 py-3">
            <Avatar name={item.user.name} className="mt-0.5" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="text-slate-700">
                <span className="font-medium text-slate-900">{item.user.name}</span> {AUDIT_LABELS[item.action] ?? item.action}
                {d.title && (
                  <>
                    {" "}
                    {item.entityType === "DOCUMENT" ? (
                      <Link href={`/documents/${item.entityId}`} className="font-medium text-brand-700 hover:underline">
                        {d.title}
                      </Link>
                    ) : (
                      <span className="font-medium text-slate-900">{d.title}</span>
                    )}
                  </>
                )}
                {d.version && <span className="ml-1 rounded bg-slate-100 px-1 font-mono text-xs">{d.version}</span>}
                {d.member && <span className="font-medium text-slate-900"> {d.member}</span>}
                {d.to && item.action === "DOCUMENT_STATUS_CHANGED" && <span className="text-slate-500"> → {d.to.replace("_", " ").toLowerCase()}</span>}
                {showProject && item.project && (
                  <span className="text-slate-500">
                    {" "}
                    em{" "}
                    <Link href={`/projects/${item.project.id}`} className="hover:underline">
                      {item.project.name}
                    </Link>
                  </span>
                )}
              </p>
              {d.changeSummary && <p className="mt-0.5 truncate text-slate-500">“{d.changeSummary}”</p>}
              <p className="mt-0.5 text-xs text-slate-400" title={formatDateTime(item.createdAt)}>
                {timeAgo(item.createdAt)}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
