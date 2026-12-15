import { diffWords } from "diff";
import { ArrowRight } from "lucide-react";
import { db } from "@/lib/db";
import { getDocumentContext } from "@/lib/queries";
import { formatBytes, formatDateTime, versionLabel } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";

export default async function ComparePage({ params, searchParams }: PageProps<"/documents/[documentId]/compare">) {
  const { documentId } = await params;
  const sp = (await searchParams) as { from?: string; to?: string };
  const { document: doc } = await getDocumentContext(documentId);
  const versions = doc.versions; // mais recente primeiro
  const toId = sp.to && versions.some((v) => v.id === sp.to) ? sp.to : versions[0].id;
  const fromId = sp.from && versions.some((v) => v.id === sp.from) ? sp.from : (versions[1] ?? versions[0]).id;

  const [from, to] = await Promise.all([
    db.documentVersion.findUniqueOrThrow({ where: { id: fromId }, include: { createdBy: { select: { name: true } } } }),
    db.documentVersion.findUniqueOrThrow({ where: { id: toId }, include: { createdBy: { select: { name: true } } } }),
  ]);

  const parts = doc.kind === "EDITOR" ? diffWords(from.contentText ?? "", to.contentText ?? "") : [];
  const added = parts.filter((p) => p.added).reduce((n, p) => n + p.value.split(/\s+/).filter(Boolean).length, 0);
  const removed = parts.filter((p) => p.removed).reduce((n, p) => n + p.value.split(/\s+/).filter(Boolean).length, 0);

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Projetos", href: "/projects" },
          { label: doc.project.name, href: `/projects/${doc.project.id}` },
          { label: doc.code, href: `/documents/${doc.id}` },
          { label: "Comparar" },
        ]}
        title="Comparar versões"
        description={doc.title}
      />
      <Card className="mb-6 p-4">
        <form className="flex flex-wrap items-end gap-3">
          <VersionSelect name="from" label="De" value={fromId} versions={versions} />
          <ArrowRight className="mb-2 h-4 w-4 text-slate-400" />
          <VersionSelect name="to" label="Para" value={toId} versions={versions} />
          <Button type="submit" variant="secondary">Comparar</Button>
          {doc.kind === "EDITOR" && (
            <p className="ml-auto text-sm">
              <span className="font-medium text-emerald-700">+{added} palavra(s)</span> ·{" "}
              <span className="font-medium text-rose-700">−{removed} palavra(s)</span>
            </p>
          )}
        </form>
      </Card>

      <div className="mb-4 grid gap-4 sm:grid-cols-2">
        {[from, to].map((v, i) => (
          <Card key={i} className="p-4 text-sm">
            <p className="font-mono text-xs font-semibold text-brand-700">{versionLabel(v)}</p>
            <p className="mt-1 text-slate-800">{v.changeSummary}</p>
            <p className="mt-1 text-xs text-slate-500">{v.createdBy.name} · {formatDateTime(v.createdAt)}</p>
            {v.fileName && <p className="mt-1 text-xs text-slate-500">{v.fileName} · {formatBytes(v.fileSize)} · sha256 {v.checksum?.slice(0, 12)}…</p>}
          </Card>
        ))}
      </div>

      {doc.kind === "EDITOR" ? (
        <Card className="p-8">
          <div className="mb-4 flex gap-4 text-xs text-slate-500">
            <span><span className="diff-added px-1">texto adicionado</span></span>
            <span><span className="diff-removed px-1">texto removido</span></span>
          </div>
          {fromId === toId ? (
            <p className="text-sm text-slate-500">Selecione duas versões diferentes.</p>
          ) : (
            <pre className="font-sans text-[15px] leading-7 whitespace-pre-wrap text-slate-800">
              {parts.map((p, i) => (
                <span key={i} className={p.added ? "diff-added" : p.removed ? "diff-removed" : undefined}>
                  {p.value}
                </span>
              ))}
            </pre>
          )}
        </Card>
      ) : (
        <Card className="p-6 text-sm text-slate-600">
          A comparação de conteúdo está disponível para documentos editados no sistema. Para arquivos enviados, compare os metadados acima ou baixe as duas versões.
        </Card>
      )}
    </>
  );
}

function VersionSelect({ name, label, value, versions }: { name: string; label: string; value: string; versions: { id: string; major: number; minor: number; changeSummary: string }[] }) {
  return (
    <label className="min-w-56 flex-1 text-sm">
      <span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>
      <Select name={name} defaultValue={value}>
        {versions.map((v) => (
          <option key={v.id} value={v.id}>
            {versionLabel(v)} — {v.changeSummary.slice(0, 60)}
          </option>
        ))}
      </Select>
    </label>
  );
}
