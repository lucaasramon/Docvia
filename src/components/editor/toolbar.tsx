"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code2,
  Columns3,
  Eraser,
  FileSearch,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  MessageSquarePlus,
  Sparkles,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Rows3,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Underline,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";

const COLORS = ["#0f172a", "#005ca9", "#16a34a", "#d97706", "#dc2626", "#7c3aed", "#64748b"];

export function Toolbar({ editor, onComment, onAi, onAnalyzeFile }: { editor: Editor; onComment: () => void; onAi?: () => void; onAnalyzeFile?: () => void }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      block: e.isActive("heading", { level: 1 })
        ? "h1"
        : e.isActive("heading", { level: 2 })
          ? "h2"
          : e.isActive("heading", { level: 3 })
            ? "h3"
            : "p",
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      highlight: e.isActive("highlight"),
      link: e.isActive("link"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
      code: e.isActive("codeBlock"),
      table: e.isActive("table"),
      align: (["left", "center", "right", "justify"] as const).find((a) => e.isActive({ textAlign: a })) ?? "left",
      color: (e.getAttributes("textStyle").color as string | undefined) ?? "",
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const chain = () => editor.chain().focus();

  function setLink() {
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Endereço do link (deixe vazio para remover):", prev ?? "https://");
    if (url === null) return;
    if (url.trim() === "") chain().extendMarkRange("link").unsetLink().run();
    else chain().extendMarkRange("link").setLink({ href: url.trim() }).run();
  }

  function addImage() {
    const url = window.prompt("URL da imagem (https://...):");
    if (url?.trim()) chain().setImage({ src: url.trim() }).run();
  }

  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-white px-3 py-1.5">
      <Btn title="Desfazer (Ctrl+Z)" onClick={() => chain().undo().run()} disabled={!s.canUndo}><Undo2 /></Btn>
      <Btn title="Refazer (Ctrl+Y)" onClick={() => chain().redo().run()} disabled={!s.canRedo}><Redo2 /></Btn>
      <Sep />
      <select
        aria-label="Estilo do parágrafo"
        value={s.block}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "p") chain().setParagraph().run();
          else chain().toggleHeading({ level: Number(v[1]) as 1 | 2 | 3 }).run();
        }}
        className="h-8 rounded-md border-0 bg-transparent pr-7 pl-2 text-sm text-slate-700 hover:bg-slate-100 focus:ring-2 focus:ring-brand-500"
      >
        <option value="p">Texto normal</option>
        <option value="h1">Título 1</option>
        <option value="h2">Título 2</option>
        <option value="h3">Título 3</option>
      </select>
      <Sep />
      <Btn title="Negrito (Ctrl+B)" active={s.bold} onClick={() => chain().toggleBold().run()}><Bold /></Btn>
      <Btn title="Itálico (Ctrl+I)" active={s.italic} onClick={() => chain().toggleItalic().run()}><Italic /></Btn>
      <Btn title="Sublinhado (Ctrl+U)" active={s.underline} onClick={() => chain().toggleUnderline().run()}><Underline /></Btn>
      <Btn title="Tachado" active={s.strike} onClick={() => chain().toggleStrike().run()}><Strikethrough /></Btn>
      <Btn title="Marca-texto" active={s.highlight} onClick={() => chain().toggleHighlight().run()}><Highlighter /></Btn>
      <div className="mx-1 flex items-center gap-0.5" role="group" aria-label="Cor do texto">
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            title={`Cor ${c}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => (c === COLORS[0] ? chain().unsetColor().run() : chain().setColor(c).run())}
            className={cn("h-4 w-4 rounded-full ring-offset-1", s.color === c && "ring-2 ring-brand-500")}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>
      <Sep />
      <Btn title="Alinhar à esquerda" active={s.align === "left"} onClick={() => chain().setTextAlign("left").run()}><AlignLeft /></Btn>
      <Btn title="Centralizar" active={s.align === "center"} onClick={() => chain().setTextAlign("center").run()}><AlignCenter /></Btn>
      <Btn title="Alinhar à direita" active={s.align === "right"} onClick={() => chain().setTextAlign("right").run()}><AlignRight /></Btn>
      <Btn title="Justificar" active={s.align === "justify"} onClick={() => chain().setTextAlign("justify").run()}><AlignJustify /></Btn>
      <Sep />
      <Btn title="Lista com marcadores" active={s.bullet} onClick={() => chain().toggleBulletList().run()}><List /></Btn>
      <Btn title="Lista numerada" active={s.ordered} onClick={() => chain().toggleOrderedList().run()}><ListOrdered /></Btn>
      <Btn title="Citação" active={s.quote} onClick={() => chain().toggleBlockquote().run()}><Quote /></Btn>
      <Btn title="Bloco de código" active={s.code} onClick={() => chain().toggleCodeBlock().run()}><Code2 /></Btn>
      <Btn title="Linha horizontal" onClick={() => chain().setHorizontalRule().run()}><Minus /></Btn>
      <Sep />
      <Btn title="Link" active={s.link} onClick={setLink}><Link2 /></Btn>
      <Btn title="Imagem por URL" onClick={addImage}><ImagePlus /></Btn>
      <Btn title="Inserir tabela 3×3" onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><TableIcon /></Btn>
      {s.table && (
        <span className="ml-1 flex items-center gap-0.5 rounded-md bg-brand-50 px-1">
          <Btn title="Adicionar linha abaixo" onClick={() => chain().addRowAfter().run()}><Rows3 /></Btn>
          <Btn title="Adicionar coluna à direita" onClick={() => chain().addColumnAfter().run()}><Columns3 /></Btn>
          <Btn title="Remover linha" onClick={() => chain().deleteRow().run()}><span className="text-[10px] font-semibold">−L</span></Btn>
          <Btn title="Remover coluna" onClick={() => chain().deleteColumn().run()}><span className="text-[10px] font-semibold">−C</span></Btn>
          <Btn title="Excluir tabela" onClick={() => chain().deleteTable().run()}><Trash2 /></Btn>
        </span>
      )}
      <Sep />
      <Btn
        title="Limpar formatação"
        onClick={() => {
          // Remove a formatação, mas mantém as marcas de comentário.
          let c = chain();
          for (const name of Object.keys(editor.schema.marks)) if (name !== "comment") c = c.unsetMark(name);
          c.clearNodes().run();
        }}
      >
        <Eraser />
      </Btn>
      <span className="ml-auto" />
      {onAnalyzeFile && (
        <button
          type="button"
          title="Envie um arquivo (PDF, Word, Excel...) e a IA aponta o que ele muda neste documento"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onAnalyzeFile}
          className="mr-1.5 flex h-8 items-center gap-1.5 rounded-md bg-violet-50 px-2.5 text-sm font-medium text-violet-800 ring-1 ring-violet-200 hover:bg-violet-100"
        >
          <FileSearch className="h-4 w-4" /> Analisar arquivo
        </button>
      )}
      {onAi && (
        <button
          type="button"
          title="Assistente de IA: com texto selecionado, reescreve o trecho; sem seleção, escreve conteúdo novo no cursor"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onAi}
          className="mr-1.5 flex h-8 items-center gap-1.5 rounded-md bg-violet-50 px-2.5 text-sm font-medium text-violet-800 ring-1 ring-violet-200 hover:bg-violet-100"
        >
          <Sparkles className="h-4 w-4" /> IA
        </button>
      )}
      <button
        type="button"
        title="Comentar o trecho selecionado (Ctrl+Alt+M)"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onComment}
        className="flex h-8 items-center gap-1.5 rounded-md bg-amber-50 px-2.5 text-sm font-medium text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
      >
        <MessageSquarePlus className="h-4 w-4" /> Comentar
      </button>
    </div>
  );
}

function Btn({ children, title, onClick, active, disabled }: { children: React.ReactNode; title: string; onClick: () => void; active?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "flex h-8 min-w-8 items-center justify-center rounded-md px-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 [&_svg]:h-4 [&_svg]:w-4",
        active && "bg-brand-100 text-brand-800 hover:bg-brand-100",
      )}
    >
      {children}
    </button>
  );
}

function Sep() {
  return <span className="mx-1 h-5 w-px bg-slate-200" />;
}
