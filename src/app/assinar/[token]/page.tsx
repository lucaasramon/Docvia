import { LegalLinks } from "@/components/legal-links";
import type { Metadata } from "next";
import { CheckCircle2, Clock, Download, FileText, Hourglass, Link2Off, XCircle } from "lucide-react";
import { db } from "@/lib/db";
import { Logo } from "@/components/logo";
import { buttonClass } from "@/components/ui/button";
import { SignPanel } from "@/components/signature/sign-panel";
import { SIGNER_ROLES, SIGNER_STATUS, type SignerRole } from "@/lib/signatures";
import { cn, formatBytes, formatDateTime, versionLabel } from "@/lib/utils";

// Link pessoal: não deve aparecer em buscadores nem vazar o endereço para outros sites.
export const metadata: Metadata = { title: "Assinatura de documento", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function SignPage({ params }: PageProps<"/assinar/[token]">) {
  const { token } = await params;
  const signer = await db.signatureSigner.findUnique({
    where: { token },
    include: {
      request: {
        include: {
          document: { include: { project: { select: { name: true } } } },
          version: true,
          createdBy: { select: { name: true } },
          signers: { orderBy: [{ stage: "asc" }, { name: "asc" }], select: { id: true, stage: true, role: true, name: true, status: true, signedAt: true } },
        },
      },
    },
  });

  if (!signer || signer.request.document.deletedAt) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 p-6 text-center">
        <Logo />
        <span className="mt-6 flex h-12 w-12 items-center justify-center rounded-full bg-slate-200 text-slate-500">
          <Link2Off className="h-6 w-6" />
        </span>
        <h1 className="text-xl font-semibold text-slate-900">Link de assinatura inválido</h1>
        <p className="max-w-md text-sm text-slate-500">O endereço pode estar incompleto, ou o documento foi removido. Peça um novo link a quem enviou.</p>
      </main>
    );
  }

  if (!signer.viewedAt && signer.status === "PENDENTE") {
    await db.signatureSigner.update({ where: { id: signer.id }, data: { viewedAt: new Date() } });
  }

  const { request } = signer;
  const { document: doc, version } = request;
  const role = signer.role as SignerRole;
  const approving = role === "APROVADOR";
  const stages = [...new Set(request.signers.map((s) => s.stage))];
  const mime = version.mimeType ?? "";

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1150px] items-center justify-between gap-3 px-4 py-2.5">
          <Logo />
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">{approving ? "Pedido de aprovação" : "Pedido de assinatura"}</span>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1150px] items-start gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          <section>
            <p className="text-xs text-slate-500">
              {doc.project.name} · <span className="font-mono">{doc.code}</span> · {versionLabel(version)}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{doc.title}</h1>
            <p className="mt-1 text-sm text-slate-600">
              Enviado por <strong>{request.createdBy.name}</strong> em {formatDateTime(request.createdAt)}
            </p>
            {request.message && <p className="mt-3 rounded-lg bg-white px-4 py-3 text-sm text-slate-700 italic ring-1 ring-slate-200">“{request.message}”</p>}
          </section>

          {version.contentHtml !== null ? (
            <article className="rounded-lg bg-white px-8 py-10 shadow-sm ring-1 ring-slate-200 sm:px-14 sm:py-12">
              <div className="doc-content" dangerouslySetInnerHTML={{ __html: version.contentHtml }} />
            </article>
          ) : (
            <div className="space-y-4">
              {mime === "application/pdf" && signer.status !== "AGUARDANDO" && (
                <iframe src={`/assinar/${token}/arquivo?inline=1`} className="h-[75vh] w-full rounded-lg bg-white ring-1 ring-slate-200" title={version.fileName ?? "PDF"} />
              )}
              <div className="flex items-center gap-4 rounded-lg bg-white p-5 ring-1 ring-slate-200">
                <FileText className="h-8 w-8 text-brand-600" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-900">{version.fileName}</p>
                  <p className="text-sm text-slate-500">{formatBytes(version.fileSize)}</p>
                </div>
                {signer.status !== "AGUARDANDO" && (
                  <a href={`/assinar/${token}/arquivo`} className={buttonClass("secondary")}>
                    <Download className="h-4 w-4" /> Baixar
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20">
          <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <p className="text-sm text-slate-500">Olá, {signer.name}</p>
            {signer.status === "PENDENTE" && request.status === "EM_ANDAMENTO" && (
              <>
                <h2 className="mb-4 text-lg font-semibold text-slate-900">{approving ? "Leia e aprove o documento" : "Leia e assine o documento"}</h2>
                <SignPanel token={token} defaultName={signer.name} role={role} />
              </>
            )}
            {signer.status === "ASSINADO" && (
              <Outcome icon={<CheckCircle2 className="h-6 w-6 text-emerald-600" />} title={approving ? "Você aprovou este documento" : "Você assinou este documento"}>
                Registrado em {formatDateTime(signer.signedAt!)}.{" "}
                {request.status === "CONCLUIDA" ? "Todos já concluíram." : "Você recebe o documento final por e-mail quando todos concluírem."}
              </Outcome>
            )}
            {signer.status === "RECUSADO" && (
              <Outcome icon={<XCircle className="h-6 w-6 text-rose-600" />} title="Você recusou este documento">
                Motivo: “{signer.declineReason}”. Quem enviou foi avisado.
              </Outcome>
            )}
            {signer.status === "AGUARDANDO" && (
              <Outcome icon={<Hourglass className="h-6 w-6 text-slate-500" />} title="Ainda não é a sua vez">
                Este documento precisa antes da aprovação de uma etapa anterior. Você recebe um e-mail quando chegar a sua vez.
              </Outcome>
            )}
            {(signer.status === "CANCELADO" || (signer.status === "PENDENTE" && request.status !== "EM_ANDAMENTO")) && (
              <Outcome icon={<XCircle className="h-6 w-6 text-slate-500" />} title="Pedido encerrado">
                {request.status === "RECUSADA" ? "Outra pessoa recusou o documento, e o pedido foi encerrado." : "Quem enviou cancelou este pedido de assinatura."}
              </Outcome>
            )}
            {signer.status !== "AGUARDANDO" && (signer.status === "ASSINADO" || request.status === "CONCLUIDA") && (
              <a href={`/assinar/${token}/pdf`} className={cn(buttonClass("secondary"), "mt-4 w-full justify-center")}>
                <Download className="h-4 w-4" /> {request.status === "CONCLUIDA" ? "Baixar documento assinado (PDF)" : "Baixar comprovante (PDF)"}
              </a>
            )}
          </section>

          <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Andamento</h3>
            <ol className="space-y-4">
              {stages.map((stage) => {
                const people = request.signers.filter((s) => s.stage === stage);
                const done = people.every((p) => p.status === "ASSINADO");
                return (
                  <li key={stage} className="relative pl-7">
                    <span
                      className={cn(
                        "absolute top-0 left-0 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold",
                        done ? "bg-emerald-600 text-white" : stage === request.currentStage && request.status === "EM_ANDAMENTO" ? "bg-sky-600 text-white" : "bg-slate-200 text-slate-600",
                      )}
                    >
                      {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : stage}
                    </span>
                    <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                      Etapa {stage} · {SIGNER_ROLES[people[0].role as SignerRole]?.label}
                    </p>
                    <ul className="mt-1 space-y-1">
                      {people.map((p) => {
                        const st = SIGNER_STATUS[p.status as keyof typeof SIGNER_STATUS];
                        return (
                          <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                            <span className={cn("truncate", p.id === signer.id ? "font-semibold text-slate-900" : "text-slate-700")}>
                              {p.name}
                              {p.id === signer.id && " (você)"}
                            </span>
                            <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1", st?.className)}>{st?.label}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                );
              })}
            </ol>
            <p className="mt-4 flex items-start gap-1.5 text-xs text-slate-500">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Cada etapa só recebe o pedido depois que todos da etapa anterior concluem.
            </p>
          </section>
          <p className="px-1 text-[11px] break-all text-slate-400">Impressão digital do conteúdo (SHA-256): {request.contentHash}</p>
          <p className="px-1 text-[11px] text-slate-500">
            Ao assinar, registramos seu nome, data, hora, endereço IP e navegador como comprovação.
          </p>
          <LegalLinks className="px-1" />
        </aside>
      </main>
    </div>
  );
}

function Outcome({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="mt-2 flex gap-3">
      {icon}
      <div>
        <p className="font-semibold text-slate-900">{title}</p>
        <p className="mt-0.5 text-sm text-slate-600">{children}</p>
      </div>
    </div>
  );
}
