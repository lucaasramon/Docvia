import type { Metadata } from "next";
import { Clock, Download, Eye, FileText, Link2Off } from "lucide-react";
import { Logo } from "@/components/logo";
import { StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { buildOutline } from "@/lib/outline";
import { isAiConfigured } from "@/lib/ai";
import { hasFeature } from "@/lib/plan";
import { SharedAsk } from "@/components/document/shared-ask";
import { registerShareView, resolveShareLink } from "@/lib/share";
import { getPassage } from "@/lib/passages";
import { PassageFocus } from "@/components/document/passage-focus";
import { formatBytes, formatDate, formatDateTime, versionLabel } from "@/lib/utils";

// Página pública: não deve aparecer em buscadores nem vazar o endereço (com o token) para outros sites.
const PRIVATE_META: Pick<Metadata, "robots" | "referrer"> = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export async function generateMetadata({ params }: PageProps<"/s/[token]">): Promise<Metadata> {
  const { token } = await params;
  const share = await resolveShareLink(token);
  return { title: share.ok ? `${share.document.code} — ${share.document.title}` : "Link indisponível", ...PRIVATE_META };
}

const UNAVAILABLE = {
  not_found: { title: "Link não encontrado", text: "O endereço pode estar incompleto, ou o documento foi removido." },
  revoked: { title: "Este link foi desativado", text: "Quem compartilhou o documento desativou este link. Peça um novo link a essa pessoa." },
  expired: { title: "Este link expirou", text: "O prazo de acesso definido por quem compartilhou terminou. Peça um novo link a essa pessoa." },
};

export default async function SharedDocumentPage({ params, searchParams }: PageProps<"/s/[token]">) {
  const { token } = await params;
  const { trecho } = await searchParams;
  const share = await resolveShareLink(token);

  if (!share.ok) {
    const msg = UNAVAILABLE[share.reason];
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 p-6 text-center">
        <Logo />
        <span className="mt-6 flex h-12 w-12 items-center justify-center rounded-full bg-slate-200 text-slate-500">
          <Link2Off className="h-6 w-6" />
        </span>
        <h1 className="text-xl font-semibold text-slate-900">{msg.title}</h1>
        <p className="max-w-md text-sm text-slate-500">{msg.text}</p>
      </main>
    );
  }

  await registerShareView(share.link.id);
  const { document: doc, version, link } = share;
  const outlined = version.contentHtml !== null ? buildOutline(version.contentHtml) : null;
  const base = `/api/share/${link.token}`;
  const mime = version.mimeType ?? "";
  const passage = outlined ? await getPassage(trecho, doc.id) : null;

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="no-print sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between gap-3 px-4 py-2.5">
          <Logo />
          <span className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
            <Eye className="h-3.5 w-3.5" /> Documento compartilhado · somente leitura
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-[1100px] space-y-5 px-4 py-6">
        <section className="no-print flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <p className="text-xs text-slate-500">
              {doc.projectName} · <span className="font-mono">{doc.code}</span>
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{doc.title}</h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="rounded bg-brand-50 px-1.5 py-0.5 font-mono font-semibold text-brand-700 ring-1 ring-brand-200">{versionLabel(version)}</span>
              <StatusBadge status={doc.status} />
              <span>
                Atualizado em {formatDateTime(version.createdAt)} por {version.createdBy}
              </span>
            </div>
            {doc.description && <p className="max-w-2xl text-sm text-slate-600">{doc.description}</p>}
          </div>
          {link.allowDownload && (
            <div className="flex flex-wrap gap-2">
              {version.contentHtml !== null ? (
                <>
                  <a href={`${base}/export?format=pdf`} className={buttonClass("secondary")}>
                    <Download className="h-4 w-4" /> Baixar PDF
                  </a>
                  <a href={`${base}/export?format=docx`} className={buttonClass("secondary")}>
                    <Download className="h-4 w-4" /> Baixar Word
                  </a>
                </>
              ) : (
                <a href={`${base}/file`} className={buttonClass("primary")}>
                  <Download className="h-4 w-4" /> Baixar arquivo
                </a>
              )}
            </div>
          )}
        </section>

        {outlined ? (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,850px)_220px] lg:justify-center">
            <article id="shared-doc-body" className="print-page rounded-lg bg-white px-8 py-10 shadow-sm ring-1 ring-slate-200 sm:px-16 sm:py-14">
              <div className="doc-content" dangerouslySetInnerHTML={{ __html: outlined.html }} />
            </article>
            {outlined.outline.length >= 3 && (
              <nav className="no-print sticky top-20 hidden max-h-[75vh] overflow-y-auto text-sm lg:block">
                <p className="mb-2 px-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Sumário</p>
                {outlined.outline.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    title={item.text}
                    className="block truncate rounded px-2 py-1 text-slate-600 hover:bg-white hover:text-slate-900"
                    style={{ paddingLeft: `${(item.level - 1) * 12 + 8}px` }}
                  >
                    {item.text}
                  </a>
                ))}
              </nav>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {mime === "application/pdf" && (
              <iframe src={`${base}/file?inline=1`} className="h-[80vh] w-full rounded-lg bg-white ring-1 ring-slate-200" title={version.fileName ?? "PDF"} />
            )}
            {/^image\/(png|jpe?g)$/.test(mime) && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`${base}/file?inline=1`} alt={version.fileName ?? ""} className="mx-auto max-h-[80vh] rounded-lg bg-white ring-1 ring-slate-200" />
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
              {!link.allowDownload && <span className="text-xs text-slate-500">Download não liberado por quem compartilhou.</span>}
            </div>
          </div>
        )}

        <footer className="no-print flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pb-6 text-xs text-slate-500">
          <span>Compartilhado por {link.createdBy} pelo Docvia</span>
          <span className="flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" />
            {link.expiresAt ? `Link válido até ${formatDate(link.expiresAt)}` : "Link sem data de expiração"}
          </span>
          <span>{link.pinned ? `Mostra a versão ${versionLabel(version)}` : "Mostra sempre a versão mais recente"}</span>
        </footer>
      </main>
      {passage && <PassageFocus anchor={passage} containerSelector="#shared-doc-body .doc-content" />}
      {link.allowQuestions && version.contentHtml !== null && isAiConfigured() && (await hasFeature(doc.organizationId, "ai")) && <SharedAsk token={link.token} title={doc.title} sharedBy={link.createdBy} />}
    </div>
  );
}
