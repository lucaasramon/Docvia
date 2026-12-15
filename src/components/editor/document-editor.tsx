"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { TextStyleKit } from "@tiptap/extension-text-style";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import { AiThinking } from "../ai-thinking";
import { ArrowLeft, Clock, Loader2, Lock, MessageSquarePlus, Save, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { acquireLock, releaseLock, saveDocumentVersion } from "@/app/actions/documents";
import { suggestChangeSummary } from "@/app/actions/ai";
import type { AiActionId } from "@/lib/ai-actions";
import { cn, formatDateTime } from "@/lib/utils";
import { Button, buttonClass } from "../ui/button";
import { CommentHighlightStyles } from "../document/comment-highlight-styles";
import { Dialog } from "../ui/dialog";
import { Field, FormError, Textarea } from "../ui/form";
import { BumpSelector } from "../document/bump-selector";
import { Toolbar } from "./toolbar";
import { CommentMark, commentIdsAtSelection, findTextRange } from "./comment-mark";
import { CommentsPanel, type CommentDraft, type PanelComment } from "./comments-panel";
import { FileAnalysisPanel } from "./file-analysis";
import { AiResultPanel, AiSelectionMenu, AiWriteDialog, selectionToHtml, type AiRequest } from "./ai-assistant";

type Props = {
  documentId: string;
  title: string;
  projectName: string;
  baseVersion: { id: string; major: number; minor: number; html: string };
  comments: PanelComment[];
  currentUserId: string;
  /** Responsável pelo projeto: pode excluir comentários de outras pessoas. */
  canModerate: boolean;
  /** IA configurada no servidor (GEMINI_API_KEY). */
  aiEnabled: boolean;
  category: string;
  /** Editor (não responsável): a alteração vai para aprovação em vez de virar versão na hora. */
  needsApproval: boolean;
  /** Proposta desta pessoa ainda aguardando aprovação: o editor abre a partir dela. */
  pendingProposal?: { id: string; html: string; changeSummary: string; bump: "major" | "minor"; createdAt: string } | null;
};

const HEARTBEAT_MS = 5 * 60 * 1000;

export function DocumentEditor({ documentId, title, projectName, baseVersion, comments: initialComments, currentUserId, canModerate, aiEnabled, needsApproval, pendingProposal }: Props) {
  const router = useRouter();
  const draftKey = `fiepdocs:draft:${documentId}:${baseVersion.id}`;
  const [lockError, setLockError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [summary, setSummary] = useState(pendingProposal?.changeSummary ?? "");
  const [bump, setBump] = useState<"minor" | "major">(pendingProposal?.bump ?? "minor");
  const [saveError, setSaveError] = useState<string>();
  const [saving, startSaving] = useTransition();
  const [draftAvailable, setDraftAvailable] = useState(false);
  const savedRef = useRef(false);
  const [comments, setComments] = useState(initialComments);
  const [commentDraft, setCommentDraft] = useState<CommentDraft | null>(null);
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  // IA: pedido em andamento, diálogo de instrução e menu de ações sobre a seleção.
  const [aiRequest, setAiRequest] = useState<AiRequest | null>(null);
  const [aiDialog, setAiDialog] = useState<"write" | "draft" | "custom" | null>(null);
  const [fileAnalysisOpen, setFileAnalysisOpen] = useState(false);
  const [aiMenuOpen, setAiMenuOpen] = useState(false);
  const [summarizing, startSummarizing] = useTransition();
  const [bumpReason, setBumpReason] = useState<string | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: true } }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Highlight,
      Image,
      TableKit.configure({ table: { resizable: true } }),
      TextStyleKit,
      CharacterCount,
      Placeholder.configure({ placeholder: "Comece a escrever o documento..." }),
      CommentMark,
    ],
    content: pendingProposal?.html ?? baseVersion.html,
    editorProps: { attributes: { class: "doc-content min-h-[60vh]" } },
    // Rascunho local (protege contra fechar a aba sem querer): oferece recuperar ao abrir.
    onCreate: ({ editor: e }) => {
      const draft = localStorage.getItem(draftKey);
      if (draft && draft !== e.getHTML()) setDraftAvailable(true);
    },
    // Cursor sobre um trecho comentado: destaca o comentário no painel.
    onSelectionUpdate: ({ editor: e }) => {
      setAiMenuOpen(false);
      const ids = commentIdsAtSelection(e);
      if (ids.length) setActiveCommentId(ids[ids.length - 1]);
    },
    onUpdate: ({ editor: e }) => {
      setDirty(true);
      try {
        localStorage.setItem(draftKey, e.getHTML());
      } catch {
        /* armazenamento cheio/indisponível: ignora */
      }
    },
  });

  const counts = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      words: e?.storage.characterCount.words() ?? 0,
      chars: e?.storage.characterCount.characters() ?? 0,
    }),
  });

  // Comentários feitos na visualização (sem marca no HTML): destaca o trecho no editor sem alterar o texto.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const marked = new Set<string>();
    editor.state.doc.descendants((node) => {
      for (const m of node.marks) if (m.type.name === "comment") marked.add(String(m.attrs.commentId));
    });
    const anchors: { id: string; from: number; to: number }[] = [];
    for (const c of comments) {
      if (!c.quote || marked.has(c.id) || (c.quotePrefix == null && c.quoteSuffix == null)) continue;
      const range = findTextRange(editor, c.quote);
      if (range) anchors.push({ id: c.id, ...range });
    }
    editor.commands.setVirtualComments(anchors);
  }, [editor, comments]);

  // Bloqueio de edição: adquire ao abrir, renova periodicamente e libera ao sair.
  useEffect(() => {
    let cancelled = false;
    acquireLock(documentId).then((r) => {
      if (!cancelled && !r.ok) setLockError(r.error);
    });
    const heartbeat = setInterval(() => acquireLock(documentId), HEARTBEAT_MS);
    const onUnload = () => navigator.sendBeacon(`/api/documents/${documentId}/unlock`);
    window.addEventListener("pagehide", onUnload);
    return () => {
      cancelled = true;
      clearInterval(heartbeat);
      window.removeEventListener("pagehide", onUnload);
      if (!savedRef.current) void releaseLock(documentId);
    };
  }, [documentId]);

  // Aviso ao sair com alterações não publicadas.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  /** Abre o cartão de novo comentário para o trecho selecionado. */
  const startComment = useCallback(() => {
    if (!editor || lockError) return;
    const { from, to, empty } = editor.state.selection;
    const quote = empty ? "" : editor.state.doc.textBetween(from, to, " ").replace(/\s+/g, " ").trim();
    if (!quote) {
      toast.info("Primeiro selecione com o mouse o trecho do texto que você quer comentar.");
      return;
    }
    editor.commands.setPendingComment({ from, to });
    setCommentDraft({ id: Date.now(), quote });
  }, [editor, lockError]);

  // Ctrl+S abre o diálogo de publicação; Ctrl+Alt+M comenta o trecho selecionado.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!lockError) setSaveOpen(true);
      }
      if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === "m") {
        e.preventDefault();
        startComment();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lockError, startComment]);

  const restoreDraft = useCallback(() => {
    const draft = localStorage.getItem(draftKey);
    if (draft && editor) {
      editor.commands.setContent(draft);
      setDirty(true);
    }
    setDraftAvailable(false);
  }, [draftKey, editor]);

  /** Dispara uma ação da IA sobre a seleção atual (ou no cursor, para ações de inserir). */
  const runAi = useCallback(
    (action: AiActionId, instruction?: string) => {
      if (!editor) return;
      const { from, to } = editor.state.selection;
      setAiMenuOpen(false);
      setAiRequest({ id: Date.now(), action, instruction, range: { from, to }, selectionHtml: selectionToHtml(editor) });
    },
    [editor],
  );

  function pickAiAction(action: AiActionId) {
    if (action === "custom") {
      setAiMenuOpen(false);
      setAiDialog("custom");
      return;
    }
    runAi(action);
  }

  function suggestSummary() {
    if (!editor) return;
    startSummarizing(async () => {
      const r = await suggestChangeSummary({ documentId, baseVersionId: baseVersion.id, html: editor.getHTML() });
      if (!r.ok || !r.data) return void toast.error(r.ok ? "Sem sugestão." : r.error);
      setSummary(r.data.summary);
      setBump(r.data.bump);
      setBumpReason(r.data.reason);
    });
  }

  const nearlyEmpty = useEditorState({ editor, selector: ({ editor: e }) => (e?.state.doc.textContent.trim().length ?? 0) < 80 });

  function publish() {
    if (!editor) return;
    setSaveError(undefined);
    startSaving(async () => {
      const r = await saveDocumentVersion({
        documentId,
        baseVersionId: baseVersion.id,
        html: editor.getHTML(),
        changeSummary: summary,
        bump,
      });
      if (!r.ok) return setSaveError(r.error);
      savedRef.current = true;
      localStorage.removeItem(draftKey);
      setDirty(false);
      if (r.data?.kind === "pending") {
        toast.success("Alteração enviada. O responsável pelo projeto foi avisado e vai aprovar ou recusar.");
        router.push(`/documents/${documentId}/changes/${r.data.requestId}`);
        return;
      }
      toast.success(`Versão ${r.data?.label} publicada.`);
      router.push(`/documents/${documentId}`);
    });
  }

  return (
    <div className="-mx-4 -my-6 flex min-h-[calc(100vh-3.5rem)] flex-col sm:-mx-8">
      <div className="sticky top-14 z-10 shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2">
          <Link href={`/documents/${documentId}`} className={buttonClass("ghost", "sm")}>
            <ArrowLeft className="h-4 w-4" /> Voltar
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">{title}</p>
            <p className="truncate text-xs text-slate-500">
              {projectName} · editando a partir da v{baseVersion.major}.{baseVersion.minor}
              {dirty && <span className="ml-2 text-amber-700">● alterações não publicadas (rascunho salvo neste navegador)</span>}
            </p>
          </div>
          <Button onClick={() => setSaveOpen(true)} disabled={!!lockError || !editor}>
            {needsApproval ? <Send className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            {needsApproval ? "Enviar para aprovação" : "Publicar nova versão"}
          </Button>
        </div>
        {editor && !lockError && <Toolbar
            editor={editor}
            onComment={startComment}
            onAi={aiEnabled ? () => (editor.state.selection.empty ? setAiDialog("write") : setAiMenuOpen(true)) : undefined}
            onAnalyzeFile={aiEnabled ? () => setFileAnalysisOpen(true) : undefined}
          />}
      </div>

      {lockError && (
        <div className="mx-auto mt-6 flex max-w-[850px] items-center gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
          <Lock className="h-4 w-4 shrink-0" /> {lockError} Você pode visualizar, mas não publicar alterações agora.
        </div>
      )}
      {needsApproval && !lockError && (
        <div className="mx-auto mt-6 flex w-full max-w-[850px] items-start gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <Clock className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {pendingProposal ? (
              <>
                Você enviou uma alteração em {formatDateTime(pendingProposal.createdAt)} que ainda aguarda aprovação, e o editor abriu com ela.
                Se enviar de novo, a proposta anterior é substituída.{" "}
                <Link href={`/documents/${documentId}/changes/${pendingProposal.id}`} className="font-medium underline">Ver proposta enviada</Link>
              </>
            ) : (
              <>Suas alterações passam pela aprovação do responsável pelo projeto. Ao terminar, clique em “Enviar para aprovação”: o documento só muda de versão depois que ele aprovar.</>
            )}
          </span>
        </div>
      )}
      {draftAvailable && !lockError && (
        <div className="mx-auto mt-6 flex w-full max-w-[850px] flex-wrap items-center gap-3 rounded-lg bg-brand-50 px-4 py-3 text-sm text-brand-800 ring-1 ring-brand-200">
          Encontramos um rascunho não publicado deste documento neste navegador.
          <span className="ml-auto flex gap-2">
            <Button size="sm" onClick={restoreDraft}>Recuperar rascunho</Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                localStorage.removeItem(draftKey);
                setDraftAvailable(false);
              }}
            >
              Descartar
            </Button>
          </span>
        </div>
      )}

      <div className="flex-1 bg-slate-100 px-4 py-8">
        <CommentHighlightStyles resolvedIds={comments.filter((c) => c.resolved).map((c) => c.id)} activeId={activeCommentId} />
        <div className="mx-auto grid max-w-[1220px] items-start gap-6 lg:grid-cols-[minmax(0,850px)_340px] lg:justify-center">
          <div className="relative rounded-sm bg-white px-8 py-12 shadow-md ring-1 ring-slate-200 sm:px-16 sm:py-16">
            {editor && aiEnabled && nearlyEmpty && !lockError && !aiRequest && (
              <button
                type="button"
                onClick={() => setAiDialog("draft")}
                className="mb-6 flex w-full items-center gap-3 rounded-lg border border-dashed border-violet-300 bg-violet-50/60 px-4 py-3 text-left hover:bg-violet-50"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700"><Sparkles className="h-4 w-4" /></span>
                <span>
                  <span className="block text-sm font-semibold text-violet-900">Começar com um rascunho da IA</span>
                  <span className="block text-xs text-violet-700">Descreva o documento com suas palavras e a IA monta a estrutura e o texto para você revisar.</span>
                </span>
              </button>
            )}
            <EditorContent editor={editor} className={cn("comments-on", lockError && "pointer-events-none opacity-70")} />
            {editor && !lockError && (
              <BubbleMenu
                editor={editor}
                shouldShow={({ editor: e, view, state }) => view.hasFocus() && !state.selection.empty && e.isEditable && !e.isActive("codeBlock") && !e.isActive("image")}
                options={{ placement: "top" }}
              >
                <div className="relative">
                  <div className="flex overflow-hidden rounded-md bg-slate-900 shadow-lg">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={startComment}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700"
                    >
                      <MessageSquarePlus className="h-4 w-4" /> Comentar
                    </button>
                    {aiEnabled && (
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setAiMenuOpen((v) => !v)}
                        className={cn("flex items-center gap-1.5 border-l border-slate-700 px-3 py-1.5 text-sm font-medium text-violet-200 hover:bg-slate-700", aiMenuOpen && "bg-slate-700")}
                      >
                        <Sparkles className="h-4 w-4" /> IA
                      </button>
                    )}
                  </div>
                  {aiMenuOpen && <AiSelectionMenu onPick={pickAiAction} />}
                </div>
              </BubbleMenu>
            )}
          </div>
          {editor && (
            <div className="lg:sticky lg:top-40 lg:h-[calc(100vh-12rem)]">
              <CommentsPanel
                editor={editor}
                documentId={documentId}
                versionId={baseVersion.id}
                currentUserId={currentUserId}
                canModerate={canModerate}
                aiEnabled={aiEnabled}
                comments={comments}
                onCommentsChange={setComments}
                draft={commentDraft}
                onDraftDone={() => setCommentDraft(null)}
                activeId={activeCommentId}
                onActivate={setActiveCommentId}
              />
            </div>
          )}
        </div>
      </div>

      <div className="sticky bottom-0 flex justify-end gap-4 border-t border-slate-200 bg-white px-4 py-1.5 text-xs text-slate-500">
        <span>{counts?.words ?? 0} palavras</span>
        <span>{counts?.chars ?? 0} caracteres</span>
        <span>Ctrl+S para publicar</span>
      </div>

      {editor && fileAnalysisOpen && (
        <FileAnalysisPanel
          editor={editor}
          documentId={documentId}
          versionId={baseVersion.id}
          currentUserId={currentUserId}
          onClose={() => setFileAnalysisOpen(false)}
          onCommentsAdded={(added) => setComments((list) => [...added, ...list])}
        />
      )}
      {editor && aiRequest && (
        <AiResultPanel
          key={aiRequest.id}
          editor={editor}
          documentId={documentId}
          request={aiRequest}
          onClose={() => setAiRequest(null)}
          onRetry={() => setAiRequest((r) => (r ? { ...r, id: Date.now() } : r))}
        />
      )}
      <AiWriteDialog
        open={aiDialog !== null}
        mode={aiDialog ?? "write"}
        onClose={() => setAiDialog(null)}
        onSubmit={(instruction) => {
          const mode = aiDialog;
          setAiDialog(null);
          if (mode) runAi(mode, instruction);
        }}
      />

      <Dialog
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        title={needsApproval ? "Enviar para aprovação" : "Publicar nova versão"}
        description={needsApproval ? "O responsável pelo projeto recebe um aviso, compara com a versão atual e aprova ou recusa. Só depois de aprovado o documento muda de versão." : "A versão atual continuará disponível no histórico."}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            publish();
          }}
          className="space-y-4"
        >
          {aiEnabled && (
            <div className="flex items-center justify-between gap-2 rounded-md bg-violet-50 px-3 py-2 text-xs text-violet-800 ring-1 ring-violet-200">
              <span>Sem ideia do que escrever? A IA compara com a versão anterior e sugere o resumo.</span>
              <Button size="sm" variant="secondary" onClick={suggestSummary} disabled={summarizing}>
                {summarizing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-violet-600" />}
                {summarizing ? "Analisando..." : "Sugerir com IA"}
              </Button>
            </div>
          )}
          {summarizing && <AiThinking messages={["Comparando com a versão anterior", "Escrevendo o resumo"]} />}
          <Field label="O que foi alterado?" htmlFor="summary" hint="Aparece no histórico de versões e na trilha de auditoria.">
            <Textarea
              id="summary"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              required
              minLength={3}
              rows={3}
              autoFocus
              placeholder="Ex.: Inclusão dos requisitos de pagamento (RF03) e ajuste do escopo"
            />
          </Field>
          <BumpSelector current={baseVersion} value={bump} onChange={setBump} />
          {bumpReason && <p className="-mt-2 text-xs text-violet-700">Sugestão da IA: {bumpReason}</p>}
          <FormError message={saveError} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSaveOpen(false)}>Continuar editando</Button>
            <Button type="submit" disabled={saving || summary.trim().length < 3}>
              {saving ? (needsApproval ? "Enviando..." : "Publicando...") : needsApproval ? "Enviar para aprovação" : "Publicar"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
