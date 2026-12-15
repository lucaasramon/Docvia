import { Download, FileText } from "lucide-react";
import { formatBytes } from "@/lib/utils";
import { buttonClass } from "../ui/button";

type Version = {
  id: string;
  contentHtml: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSize: number | null;
};

/** Renderiza o conteúdo de uma versão: HTML (já sanitizado ao salvar) ou pré-visualização do arquivo. */
export function DocumentBody({ version, highlightComments }: { version: Version; highlightComments?: boolean }) {
  if (version.contentHtml !== null) {
    return (
      <article className="print-page mx-auto max-w-[850px] rounded-lg bg-white px-8 py-10 shadow-sm ring-1 ring-slate-200 sm:px-16 sm:py-14">
        <div className={highlightComments ? "doc-content comments-on" : "doc-content"} dangerouslySetInnerHTML={{ __html: version.contentHtml }} />
      </article>
    );
  }

  const url = `/api/files/${version.id}`;
  const mime = version.mimeType ?? "";
  return (
    <div className="space-y-4">
      {mime === "application/pdf" && (
        <iframe src={`${url}?inline=1`} className="h-[75vh] w-full rounded-lg bg-white ring-1 ring-slate-200" title={version.fileName ?? "PDF"} />
      )}
      {/^image\/(png|jpe?g)$/.test(mime) && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`${url}?inline=1`} alt={version.fileName ?? ""} className="mx-auto max-h-[75vh] rounded-lg bg-white ring-1 ring-slate-200" />
      )}
      <div className="flex items-center gap-4 rounded-lg bg-white p-5 ring-1 ring-slate-200">
        <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
          <FileText className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-slate-900">{version.fileName}</p>
          <p className="text-sm text-slate-500">
            {mime || "arquivo"} · {formatBytes(version.fileSize)}
          </p>
        </div>
        <a href={url} className={buttonClass("primary")}>
          <Download className="h-4 w-4" /> Baixar
        </a>
      </div>
    </div>
  );
}
