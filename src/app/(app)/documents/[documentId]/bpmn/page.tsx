import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { AlertTriangle, CircleAlert, GitBranch, Info, Layers, Lightbulb, Users, Workflow } from "lucide-react";
import { db } from "@/lib/db";
import { getDocumentContext } from "@/lib/queries";
import { getPlanFlags } from "@/lib/plan";
import { BPMN_ACTIVE, findStaleBpmnJobs, runBpmnJob } from "@/lib/bpmn-job";
import type { BpmnDiagram } from "@/lib/bpmn-model";
import { formatDateTime, versionLabel } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { DocumentTabs } from "@/components/document/document-tabs";
import { BpmnGenerateButton } from "@/components/bpmn/bpmn-generate-button";
import { BpmnProgress } from "@/components/bpmn/bpmn-progress";
import { BpmnViewer } from "@/components/bpmn/bpmn-viewer";

export const metadata: Metadata = { title: "BPMN do documento" };

export default async function DocumentBpmnPage({ params, searchParams }: PageProps<"/documents/[documentId]/bpmn">) {
  const { documentId } = await params;
  const { desenho } = await searchParams;
  const { document: doc, access, user } = await getDocumentContext(documentId);
  const latest = doc.versions[0];
  const documentLabel = `${doc.code} — ${doc.title}`;

  // Gerações que pararam no meio (servidor reiniciou) continuam de onde estavam.
  for (const id of await findStaleBpmnJobs(documentId)) after(() => runBpmnJob(id));

  const [active, done, lastFailure] = await Promise.all([
    db.bpmnDiagram.findFirst({ where: { documentId, status: { in: BPMN_ACTIVE } }, orderBy: { createdAt: "desc" } }),
    db.bpmnDiagram.findMany({
      where: { documentId, status: "CONCLUIDO" },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, createdAt: true, finishedAt: true, versionId: true, resultJson: true, createdBy: { select: { name: true } }, version: { select: { major: true, minor: true } } },
    }),
    db.bpmnDiagram.findFirst({ where: { documentId, status: "FALHOU" }, orderBy: { createdAt: "desc" }, select: { id: true, error: true, createdAt: true } }),
  ]);
  const current = done.find((d) => d.id === desenho) ?? done[0] ?? null;
  let diagram: BpmnDiagram | null = null;
  try {
    diagram = current?.resultJson ? (JSON.parse(current.resultJson) as BpmnDiagram) : null;
  } catch {
    diagram = null;
  }
  const showFailure = !active && lastFailure && (!done[0] || lastFailure.createdAt > done[0].createdAt);
  const flags = await getPlanFlags(user.organizationId);
  const aiReady = flags.aiConfigured;
  const canGenerate = access.canEdit && aiReady;
  const outdated = current && current.versionId !== latest.id;

  const stats = diagram
    ? {
        processos: diagram.processos.length,
        raias: new Set(diagram.processos.flatMap((p) => p.raias.map((r) => r.nome))).size,
        passos: diagram.processos.reduce((n, p) => n + p.elementos.filter((e) => e.tipo.startsWith("tarefa") || e.tipo === "subprocesso").length, 0),
        decisoes: diagram.processos.reduce((n, p) => n + p.elementos.filter((e) => e.tipo === "decisao").length, 0),
      }
    : null;

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Projetos", href: "/projects" },
          { label: doc.project.name, href: `/projects/${doc.project.id}` },
          { label: doc.code, href: `/documents/${doc.id}` },
          { label: "BPMN" },
        ]}
        title={doc.title}
        badge={
          <>
            <span className="rounded bg-brand-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-brand-700 ring-1 ring-brand-200">{versionLabel(latest)}</span>
            <StatusBadge status={doc.status} />
          </>
        }
        actions={canGenerate && !active && diagram && <BpmnGenerateButton documentId={doc.id} documentLabel={documentLabel} again />}
      />
      <DocumentTabs documentId={doc.id} active="bpmn" />

      <div className="space-y-5">
        {active && (
          <BpmnProgress
            diagramId={active.id}
            documentId={doc.id}
            documentLabel={documentLabel}
            canCancel={active.createdById === user.id || access.canManage}
            initial={{
              status: active.status,
              progress: active.progress,
              stepLabel: active.stepLabel,
              totalParts: active.totalParts,
              doneParts: active.doneParts,
              startedAt: (active.startedAt ?? active.createdAt).toISOString(),
            }}
          />
        )}

        {showFailure && (
          <div className="flex flex-wrap items-start gap-3 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-900 ring-1 ring-rose-200">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="font-medium">A última tentativa de gerar o desenho não deu certo.</p>
              <p className="mt-0.5 text-rose-800">{lastFailure.error}</p>
            </div>
            {canGenerate && <BpmnGenerateButton documentId={doc.id} documentLabel={documentLabel} again />}
          </div>
        )}

        {!aiReady && access.canEdit && (
          <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{flags.ai ? "A IA não está configurada neste servidor (GEMINI_API_KEY), então não dá para gerar o desenho." : `A geração de desenhos com IA não faz parte do plano ${flags.label}.`}
          </div>
        )}

        {diagram && current ? (
          <>
            {outdated && (
              <div className="flex flex-wrap items-center gap-3 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
                <Info className="h-4 w-4 shrink-0" />
                <span className="flex-1">
                  Este desenho foi feito a partir da <strong>{versionLabel(current.version)}</strong>, mas o documento já está na <strong>{versionLabel(latest)}</strong>.
                  {canGenerate && !active && " Gere de novo para refletir as mudanças."}
                </span>
                {canGenerate && !active && <BpmnGenerateButton documentId={doc.id} documentLabel={documentLabel} again />}
              </div>
            )}

            <section className="grid gap-4 lg:grid-cols-[1fr_auto]">
              <div className="rounded-xl bg-white p-5 ring-1 ring-slate-200">
                <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-violet-700 uppercase">
                  <Workflow className="h-3.5 w-3.5" /> Desenho gerado pela IA a partir da documentação
                </p>
                <h2 className="mt-1.5 text-lg font-semibold text-slate-900">{diagram.titulo}</h2>
                <p className="mt-1.5 max-w-4xl text-sm leading-relaxed text-slate-600">{diagram.resumo}</p>
                <p className="mt-3 text-xs text-slate-400">
                  {versionLabel(current.version)} · gerado em {formatDateTime(current.finishedAt ?? current.createdAt)} a pedido de {current.createdBy.name} · confira com o documento antes de usar como oficial
                </p>
                {done.length > 1 && (
                  <details className="mt-2 text-xs">
                    <summary className="cursor-pointer text-brand-600 hover:underline">Desenhos anteriores ({done.length - 1})</summary>
                    <ul className="mt-1.5 space-y-1">
                      {done.map((d) => (
                        <li key={d.id}>
                          <Link href={`/documents/${doc.id}/bpmn?desenho=${d.id}`} className={d.id === current.id ? "font-semibold text-slate-800" : "text-slate-600 hover:text-brand-700 hover:underline"}>
                            {formatDateTime(d.finishedAt ?? d.createdAt)} · {versionLabel(d.version)} · {d.createdBy.name}
                            {d.id === current.id && " (aberto)"}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
              {stats && (
                <div className="grid grid-cols-2 gap-2 lg:w-72">
                  <Stat icon={<Layers className="h-4 w-4" />} label="Processos" value={stats.processos} />
                  <Stat icon={<Users className="h-4 w-4" />} label="Responsáveis" value={stats.raias} />
                  <Stat icon={<Workflow className="h-4 w-4" />} label="Passos" value={stats.passos} />
                  <Stat icon={<GitBranch className="h-4 w-4" />} label="Decisões" value={stats.decisoes} />
                </div>
              )}
            </section>

            <BpmnViewer diagram={diagram} documentId={doc.id} documentCode={doc.code} canCite={doc.kind === "EDITOR"} />

            {(diagram.processos.length > 0 || diagram.lacunas?.length) && (
              <section className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl bg-white p-5 ring-1 ring-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">Processos deste desenho</h3>
                  <ol className="mt-3 space-y-3">
                    {diagram.processos.map((p, i) => (
                      <li key={p.id} className="flex gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">{i + 1}</span>
                        <div>
                          <p className="text-sm font-medium text-slate-800">{p.nome}</p>
                          <p className="text-xs leading-relaxed text-slate-500">{p.objetivo}</p>
                          <p className="mt-1 text-[11px] text-slate-400">{p.raias.map((r) => r.nome).join(" · ")}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
                {!!diagram.lacunas?.length && (
                  <div className="rounded-xl bg-amber-50/60 p-5 ring-1 ring-amber-200">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                      <Lightbulb className="h-4 w-4" /> Pontos que o documento não deixa claros
                    </h3>
                    <p className="mt-1 text-xs text-amber-800/80">Bom ponto de partida para completar a documentação.</p>
                    <ul className="mt-3 space-y-2">
                      {diagram.lacunas.map((l, i) => (
                        <li key={i} className="flex gap-2 text-sm text-amber-950">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                          {l}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}
          </>
        ) : (
          !active && (
            <div className="relative overflow-hidden rounded-2xl bg-white px-6 py-12 text-center ring-1 ring-slate-200">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-violet-600 text-white shadow-lg">
                <Workflow className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-slate-900">Veja este documento como um fluxograma BPMN</h2>
              <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
                A IA lê a documentação e desenha o processo: quem faz cada passo (raias), em que ordem, as decisões e os caminhos. Clique em qualquer passo para ver os detalhes e o trecho do documento que o justifica.
              </p>
              <p className="mx-auto mt-1 max-w-xl text-xs text-slate-400">Documentos grandes são lidos em partes e podem levar alguns minutos. Você pode continuar usando o sistema enquanto isso.</p>
              <div className="mt-6 flex justify-center">
                {canGenerate ? (
                  <BpmnGenerateButton documentId={doc.id} documentLabel={documentLabel} size="lg" />
                ) : (
                  <p className="text-sm text-slate-500">{access.canEdit ? "" : "Peça a um editor do projeto para gerar o desenho."}</p>
                )}
              </div>
            </div>
          )
        )}
      </div>
    </>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="rounded-xl bg-white px-4 py-3 ring-1 ring-slate-200">
      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        {icon} {label}
      </p>
      <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">{value}</p>
    </div>
  );
}
