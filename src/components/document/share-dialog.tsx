"use client";

import { useState, useTransition } from "react";
import { Check, ChevronDown, Copy, Eye, Globe, Link2, Loader2, Lock, MessageCircleQuestion, Share2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createShareLink, revokeShareLink } from "@/app/actions/share";
import type { ShareLinkItem } from "@/lib/share";
import { cn, formatDate, timeAgo } from "@/lib/utils";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Label, Select } from "../ui/form";

const EXPIRY = [
  { value: "7", label: "7 dias" },
  { value: "30", label: "30 dias" },
  { value: "90", label: "90 dias" },
  { value: "never", label: "Sem expiração" },
];

async function copy(text: string, what = "Link copiado.") {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(what);
  } catch {
    // Sem permissão de área de transferência (ex.: http fora do localhost): mostra para copiar à mão.
    window.prompt("Copie o link:", text);
  }
}

/**
 * Botão "Compartilhar": copia o link interno (para quem tem acesso ao sistema) e
 * gerencia links públicos, somente leitura, que abrem sem login.
 */
export function ShareDialog({
  documentId,
  documentTitle,
  latestVersion,
  links: initialLinks,
  canCreate,
  planNotice,
  canManage,
  currentUserId,
  questionsAvailable,
  initialOpen = false,
  focusLinkId,
}: {
  documentId: string;
  documentTitle: string;
  latestVersion: { id: string; label: string };
  links: ShareLinkItem[];
  canCreate: boolean;
  /** Quando o plano não inclui links públicos: explica no lugar do formulário. */
  planNotice?: string;
  canManage: boolean;
  currentUserId: string;
  /** A IA está configurada e o documento tem texto: o link pode responder perguntas. */
  questionsAvailable: boolean;
  /** Abre já aberto (ex.: vindo do aviso "perguntaram pelo link público"). */
  initialOpen?: boolean;
  /** Link cujas perguntas aparecem já abertas. */
  focusLinkId?: string;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [allowQuestions, setAllowQuestions] = useState(true);
  const [showQuestions, setShowQuestions] = useState<string | null>(focusLinkId ?? null);
  const [links, setLinks] = useState(initialLinks);
  const [expiry, setExpiry] = useState("30");
  const [pin, setPin] = useState(false);
  const [allowDownload, setAllowDownload] = useState(true);
  const [creating, startCreating] = useTransition();
  const [revoking, setRevoking] = useState<string | null>(null);
  const [justCreated, setJustCreated] = useState<string | null>(null);

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const internalUrl = `${origin}/documents/${documentId}`;
  const publicUrl = (token: string) => `${origin}/s/${token}`;

  function openDialog() {
    setLinks(initialLinks);
    setJustCreated(null);
    setOpen(true);
  }

  function create() {
    startCreating(async () => {
      const res = await createShareLink({
        documentId,
        expiresInDays: expiry === "never" ? null : (Number(expiry) as 7 | 30 | 90),
        pinVersionId: pin ? latestVersion.id : null,
        allowDownload,
        allowQuestions: questionsAvailable && allowQuestions,
      });
      if (!res.ok || !res.data) return void toast.error(res.ok ? "Não foi possível criar o link." : res.error);
      const link = res.data;
      setLinks((list) => [link, ...list]);
      setJustCreated(link.id);
      await copy(publicUrl(link.token), "Link público criado e copiado. É só colar e enviar.");
    });
  }

  async function revoke(id: string) {
    if (!window.confirm("Desativar este link? Quem tiver o endereço não vai mais conseguir abrir o documento.")) return;
    setRevoking(id);
    const res = await revokeShareLink(id);
    setRevoking(null);
    if (!res.ok) return void toast.error(res.error);
    setLinks((list) => list.filter((l) => l.id !== id));
    toast.success("Link desativado.");
  }

  return (
    <>
      <Button variant="secondary" onClick={openDialog}>
        <Share2 className="h-4 w-4" /> Compartilhar
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Compartilhar documento" description={documentTitle} className="max-w-xl">
        <div className="space-y-6">
          {/* Link interno */}
          <section className="space-y-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Lock className="h-4 w-4 text-slate-500" /> Link para colegas com acesso ao Docvia
            </h3>
            <div className="flex gap-2">
              <input readOnly value={internalUrl} onFocus={(e) => e.target.select()} className="h-9 min-w-0 flex-1 rounded-md bg-slate-50 px-3 font-mono text-xs text-slate-600 ring-1 ring-slate-200" />
              <Button variant="secondary" onClick={() => copy(internalUrl)}>
                <Copy className="h-4 w-4" /> Copiar
              </Button>
            </div>
            <p className="text-xs text-slate-500">Pede login. Mostra o documento completo, com comentários e histórico.</p>
          </section>

          {/* Link público */}
          <section className="space-y-3 border-t border-slate-100 pt-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Globe className="h-4 w-4 text-brand-600" /> Link público (sem login)
            </h3>
            <p className="text-xs text-slate-500">
              Qualquer pessoa com o link pode <strong>ler</strong> o documento, inclusive quem é de fora da Docvia. Não mostra comentários, histórico nem
              outros documentos. Você pode desativar o link quando quiser.
            </p>

            {planNotice ? (
              <p className="rounded-lg bg-brand-50 px-3 py-2.5 text-sm text-brand-900 ring-1 ring-brand-100">{planNotice} Fale com o administrador para mudar de plano.</p>
            ) : canCreate ? (
              <div className="space-y-3 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="share-expiry">Válido por</Label>
                    <Select id="share-expiry" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
                      {EXPIRY.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="share-version">Versão mostrada</Label>
                    <Select id="share-version" value={pin ? "pin" : "latest"} onChange={(e) => setPin(e.target.value === "pin")}>
                      <option value="latest">Sempre a mais recente</option>
                      <option value="pin">Só a {latestVersion.label} (atual)</option>
                    </Select>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={allowDownload} onChange={(e) => setAllowDownload(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-600" />
                  Permitir baixar em PDF/Word (ou o arquivo original)
                </label>
                {questionsAvailable && (
                  <label className="flex items-start gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={allowQuestions} onChange={(e) => setAllowQuestions(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600" />
                    <span>
                      Permitir perguntas à IA (“Pergunte a este documento”)
                      <span className="block text-xs text-slate-500">A IA responde só com o conteúdo deste documento. As perguntas aparecem aqui e você é avisado.</span>
                    </span>
                  </label>
                )}
                <Button onClick={create} disabled={creating} className="w-full justify-center">
                  {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                  {creating ? "Criando..." : "Criar link público e copiar"}
                </Button>
              </div>
            ) : (
              <p className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200">
                Só editores e responsáveis do projeto podem criar links públicos. Peça a um deles, ou envie o link interno acima.
              </p>
            )}

            {links.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500">Links ativos ({links.length})</p>
                <ul className="space-y-2">
                  {links.map((l) => {
                    const url = publicUrl(l.token);
                    const canRevoke = canManage || l.createdById === currentUserId;
                    return (
                      <li key={l.id} className={cn("rounded-lg p-3 ring-1", l.id === justCreated ? "bg-emerald-50 ring-emerald-200" : "bg-white ring-slate-200")}>
                        <div className="flex items-center gap-2">
                          <input readOnly value={url} onFocus={(e) => e.target.select()} className="h-8 min-w-0 flex-1 rounded bg-slate-50 px-2 font-mono text-xs text-slate-600 ring-1 ring-slate-200" />
                          <Button size="sm" variant="secondary" onClick={() => copy(url)} title="Copiar link">
                            {l.id === justCreated ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />} Copiar
                          </Button>
                          {canRevoke && (
                            <Button size="icon" variant="ghost" onClick={() => revoke(l.id)} disabled={revoking === l.id} title="Desativar link" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700">
                              {revoking === l.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                            </Button>
                          )}
                        </div>
                        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                          <span>{l.expiresAt ? `Expira em ${formatDate(l.expiresAt)}` : "Sem expiração"}</span>
                          <span>{l.pinnedVersion ? `Só a ${l.pinnedVersion}` : "Versão mais recente"}</span>
                          <span>{l.allowDownload ? "Download liberado" : "Sem download"}</span>
                          {l.allowQuestions && questionsAvailable && <span>Responde perguntas</span>}
                          <span className="flex items-center gap-1">
                            <Eye className="h-3 w-3" /> {l.views} {l.views === 1 ? "visualização" : "visualizações"}
                            {l.lastViewedAt && ` (última ${timeAgo(l.lastViewedAt)})`}
                          </span>
                          <span>Criado por {l.createdBy}</span>
                        </p>
                        {l.questionCount > 0 && (
                          <div className="mt-2">
                            <button
                              type="button"
                              onClick={() => setShowQuestions((id) => (id === l.id ? null : l.id))}
                              className="flex items-center gap-1 text-xs font-medium text-violet-700 hover:underline"
                            >
                              <MessageCircleQuestion className="h-3.5 w-3.5" /> {l.questionCount} {l.questionCount === 1 ? "pergunta recebida" : "perguntas recebidas"}
                              <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", showQuestions === l.id && "rotate-180")} />
                            </button>
                            {showQuestions === l.id && (
                              <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                                {l.questions.map((q) => (
                                  <li key={q.id} className="rounded-md bg-violet-50/60 px-2.5 py-2 text-xs ring-1 ring-violet-100">
                                    <p className="font-medium text-slate-900">
                                      “{q.question}” <span className="font-normal text-slate-400">· {timeAgo(q.createdAt)}</span>
                                    </p>
                                    <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-slate-600">{q.answer || "(sem resposta)"}</p>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>
        </div>
      </Dialog>
    </>
  );
}
