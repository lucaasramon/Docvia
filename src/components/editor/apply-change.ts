import type { Editor } from "@tiptap/react";

const escape = (s: string) => s.replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch]!);

/** Parágrafos do texto proposto (linhas começando com "- " ou "• " viram itens de lista). */
function toHtml(lines: string[]) {
  const html: string[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) html.push(`<ul>${list.map((l) => `<li><p>${escape(l)}</p></li>`).join("")}</ul>`);
    list = [];
  };
  for (const line of lines) {
    const item = /^\s*(?:[-•*]|\d+[.)])\s+(.*)$/.exec(line);
    if (item) list.push(item[1]);
    else {
      flush();
      html.push(`<p>${escape(line)}</p>`);
    }
  }
  flush();
  return html.join("");
}

/** Posição logo depois do bloco (parágrafo, lista, tabela) onde está `pos`. */
function afterBlock(editor: Editor, pos: number) {
  const $pos = editor.state.doc.resolve(Math.min(pos, editor.state.doc.content.size));
  return $pos.depth > 0 ? $pos.after(1) : editor.state.doc.content.size;
}

/**
 * Aplica no editor uma mudança proposta pela IA (sugestão de comentário, análise de arquivo...).
 * - replace: troca o trecho; se o texto novo tiver várias linhas, as demais entram como parágrafos logo abaixo.
 * - insert_after: acrescenta o texto depois do bloco onde está o trecho.
 */
export function applyTextChange(editor: Editor, range: { from: number; to: number }, mode: "replace" | "insert_after", text: string) {
  const lines = text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return false;
  if (mode === "insert_after") {
    return editor.chain().focus().insertContentAt(afterBlock(editor, range.to), toHtml(lines)).run();
  }
  const [first, ...rest] = lines;
  const chain = editor.chain().focus().insertContentAt(range, escape(first));
  if (!rest.length) return chain.run();
  chain.run();
  // Depois da troca, o fim do trecho fica em from + tamanho do texto novo.
  return editor.chain().insertContentAt(afterBlock(editor, range.from + first.length), toHtml(rest)).run();
}
