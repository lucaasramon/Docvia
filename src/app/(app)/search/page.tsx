import Link from "next/link";
import type { Metadata } from "next";
import { FileText, FolderKanban, Paperclip, Search } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { DOCUMENT_CATEGORIES, DOCUMENT_STATUS, type DocumentCategory } from "@/lib/constants";
import { timeAgo } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/empty-state";
import { visibleProjects } from "@/lib/permissions";

export const metadata: Metadata = { title: "Buscar" };

function snippet(text: string | null | undefined, q: string) {
  if (!text || !q) return null;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return null;
  const start = Math.max(0, i - 80);
  const end = Math.min(text.length, i + q.length + 120);
  return { before: (start > 0 ? "…" : "") + text.slice(start, i), match: text.slice(i, i + q.length), after: text.slice(i + q.length, end) + (end < text.length ? "…" : "") };
}

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const user = await requireUser();
  const sp = (await searchParams) as { q?: string; status?: string; category?: string };
  const q = (sp.q ?? "").trim();
  const hasFilters = !!(q || sp.status || sp.category);

  const [projects, documents] = hasFilters
    ? await Promise.all([
        q
          ? db.project.findMany({ where: { ...visibleProjects(user), OR: [{ name: { contains: q } }, { code: { contains: q } }, { description: { contains: q } }] }, take: 6 })
          : Promise.resolve([]),
        db.document.findMany({
          where: {
            deletedAt: null,
            project: visibleProjects(user),
            ...(sp.status ? { status: sp.status } : {}),
            ...(sp.category ? { category: sp.category } : {}),
            ...(q
              ? {
                  OR: [
                    { title: { contains: q } },
                    { code: { contains: q } },
                    { tags: { contains: q.toLowerCase() } },
                    { description: { contains: q } },
                    // busca no conteúdo da versão mais recente (e anteriores)
                    { versions: { some: { OR: [{ contentText: { contains: q } }, { fileName: { contains: q } }, { changeSummary: { contains: q } }] } } },
                  ],
                }
              : {}),
          },
          include: {
            project: { select: { id: true, name: true } },
            versions: { orderBy: [{ major: "desc" }, { minor: "desc" }], take: 1, select: { contentText: true, createdAt: true, major: true, minor: true } },
          },
          orderBy: { updatedAt: "desc" },
          take: 50,
        }),
      ])
    : [[], []];

  return (
    <>
      <PageHeader title="Buscar documentos" description="Pesquise por título, código, tags ou pelo conteúdo dos documentos." />
      <Card className="mb-6 p-4">
        <form className="flex flex-wrap gap-2">
          <div className="relative min-w-64 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input name="q" defaultValue={q} placeholder="O que você procura?" className="pl-9" autoFocus />
          </div>
          <Select name="status" defaultValue={sp.status ?? ""} className="w-auto">
            <option value="">Qualquer status</option>
            {Object.entries(DOCUMENT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </Select>
          <Select name="category" defaultValue={sp.category ?? ""} className="w-auto">
            <option value="">Qualquer categoria</option>
            {Object.entries(DOCUMENT_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <Button type="submit">Buscar</Button>
        </form>
      </Card>

      {!hasFilters ? (
        <Card><EmptyState icon={<Search className="h-5 w-5" />} title="Digite um termo para buscar" description="A busca considera o conteúdo de todas as versões dos documentos editados no sistema." /></Card>
      ) : (
        <div className="space-y-6">
          {projects.length > 0 && (
            <div>
              <h2 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">Projetos</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {projects.map((p) => (
                  <Link key={p.id} href={`/projects/${p.id}`}>
                    <Card className="flex items-center gap-3 p-4 hover:ring-brand-200">
                      <FolderKanban className="h-5 w-5 text-brand-600" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{p.name}</span>
                        <span className="font-mono text-xs text-slate-400">{p.code}</span>
                      </span>
                    </Card>
                  </Link>
                ))}
              </div>
            </div>
          )}
          <div>
            <h2 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">Documentos ({documents.length})</h2>
            <Card>
              {documents.length === 0 ? (
                <EmptyState icon={<FileText className="h-5 w-5" />} title="Nenhum documento encontrado" />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {documents.map((d) => {
                    const s = snippet(d.versions[0]?.contentText, q);
                    return (
                      <li key={d.id}>
                        <Link href={`/documents/${d.id}`} className="flex gap-3 px-5 py-4 hover:bg-slate-50">
                          {d.kind === "ARQUIVO" ? <Paperclip className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> : <FileText className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" />}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-slate-900">{d.title}</span>
                              <StatusBadge status={d.status} />
                            </div>
                            <p className="text-xs text-slate-500">
                              {d.project.name} · {d.code} · {DOCUMENT_CATEGORIES[d.category as DocumentCategory]} · v{d.versions[0]?.major}.{d.versions[0]?.minor} · {timeAgo(d.versions[0]?.createdAt ?? d.updatedAt)}
                            </p>
                            {s && (
                              <p className="mt-1 text-sm text-slate-600">
                                {s.before}<mark className="rounded-sm bg-yellow-200 px-0.5">{s.match}</mark>{s.after}
                              </p>
                            )}
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
