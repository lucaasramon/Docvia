import { Mark, mergeAttributes, type Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    comment: {
      /** Marca a seleção atual (ou o intervalo informado) com o comentário. */
      setComment: (commentId: string, range?: { from: number; to: number }) => ReturnType;
      /** Remove do documento todas as marcas de um comentário. */
      unsetComment: (commentId: string) => ReturnType;
      /** Destaque provisório do trecho enquanto o comentário está sendo escrito. */
      setPendingComment: (range: { from: number; to: number } | null) => ReturnType;
      /** Destaca (sem alterar o documento) comentários feitos na visualização. */
      setVirtualComments: (anchors: { id: string; from: number; to: number }[]) => ReturnType;
    };
  }
}

const pendingKey = new PluginKey<DecorationSet>("pendingComment");
const virtualKey = new PluginKey<DecorationSet>("virtualComments");

/**
 * Trecho comentado: `<span data-comment-id="...">`. A marca fica no HTML do documento,
 * então acompanha o texto quando ele é editado e aparece na página de visualização.
 */
export const CommentMark = Mark.create({
  name: "comment",
  inclusive: false, // digitar logo após o trecho não estende o comentário
  excludes: "",

  addAttributes() {
    return {
      commentId: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-comment-id"),
        renderHTML: (attrs) => (attrs.commentId ? { "data-comment-id": attrs.commentId } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-comment-id]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setComment:
        (commentId, range) =>
        ({ tr, state, dispatch }) => {
          const { from, to } = range ?? state.selection;
          if (from === to) return false;
          if (dispatch) tr.addMark(from, to, this.type.create({ commentId }));
          return true;
        },
      unsetComment:
        (commentId) =>
        ({ tr, state, dispatch }) => {
          state.doc.descendants((node, pos) => {
            const mark = node.marks.find((m) => m.type === this.type && m.attrs.commentId === commentId);
            if (mark && dispatch) tr.removeMark(pos, pos + node.nodeSize, mark);
          });
          return true;
        },
      setPendingComment:
        (range) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(pendingKey, range);
          return true;
        },
      setVirtualComments:
        (anchors) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(virtualKey, anchors).setMeta("addToHistory", false);
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: pendingKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, set) {
            const meta = tr.getMeta(pendingKey) as { from: number; to: number } | null | undefined;
            if (meta === null) return DecorationSet.empty;
            if (meta) return DecorationSet.create(tr.doc, [Decoration.inline(meta.from, meta.to, { class: "comment-pending" })]);
            return set.map(tr.mapping, tr.doc);
          },
        },
        props: {
          decorations(state) {
            return pendingKey.getState(state);
          },
        },
      }),
      // Comentários feitos na visualização não têm marca no HTML: aparecem como decoração,
      // que acompanha as edições sem deixar o documento "com alterações".
      new Plugin<DecorationSet>({
        key: virtualKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, set) {
            const meta = tr.getMeta(virtualKey) as { id: string; from: number; to: number }[] | undefined;
            if (meta)
              return DecorationSet.create(
                tr.doc,
                meta.map((a) => Decoration.inline(a.from, a.to, { nodeName: "span", "data-comment-id": a.id }, { commentId: a.id })),
              );
            return set.map(tr.mapping, tr.doc);
          },
        },
        props: {
          decorations(state) {
            return virtualKey.getState(state);
          },
        },
      }),
    ];
  },
});

/** Posição (de/até) do primeiro trecho marcado com o comentário, ou null se ele não está mais no texto. */
export function findCommentRange(editor: Editor, commentId: string): { from: number; to: number } | null {
  let range: { from: number; to: number } | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (range && pos > range.to) return false;
    if (node.marks.some((m) => m.type.name === "comment" && m.attrs.commentId === commentId)) {
      if (!range) range = { from: pos, to: pos + node.nodeSize };
      else if (pos === range.to) range.to = pos + node.nodeSize;
    }
  });
  return range ?? virtualCommentRanges(editor).get(commentId) ?? null;
}

/** Trechos dos comentários feitos na visualização (id → posição atual no texto). */
export function virtualCommentRanges(editor: Editor): Map<string, { from: number; to: number }> {
  const ranges = new Map<string, { from: number; to: number }>();
  for (const d of virtualKey.getState(editor.state)?.find() ?? []) {
    const id = String((d.spec as { commentId?: string }).commentId);
    const cur = ranges.get(id);
    if (!cur) ranges.set(id, { from: d.from, to: d.to });
    else ranges.set(id, { from: Math.min(cur.from, d.from), to: Math.max(cur.to, d.to) });
  }
  return ranges;
}

/** Ids de todos os comentários marcados no texto (inclui os feitos na visualização). */
export function commentIdsInDocument(editor: Editor): string[] {
  const ids = new Set<string>(virtualCommentRanges(editor).keys());
  editor.state.doc.descendants((node) => {
    for (const m of node.marks) if (m.type.name === "comment" && m.attrs.commentId) ids.add(String(m.attrs.commentId));
  });
  return [...ids];
}

/** Intervalo do destaque provisório (já ajustado às edições feitas desde que foi criado). */
export function getPendingCommentRange(editor: Editor): { from: number; to: number } | null {
  const deco = pendingKey.getState(editor.state)?.find()[0];
  return deco ? { from: deco.from, to: deco.to } : null;
}

/** Ids de comentários sob o cursor (o mais interno por último). */
export function commentIdsAtSelection(editor: Editor): string[] {
  const { $from, from } = editor.state.selection;
  const ids = $from.marks().filter((m) => m.type.name === "comment").map((m) => String(m.attrs.commentId));
  for (const [id, r] of virtualCommentRanges(editor)) if (from >= r.from && from < r.to && !ids.includes(id)) ids.push(id);
  return ids;
}

/**
 * Procura um trecho de texto no documento (dentro de um mesmo parágrafo/célula) e devolve sua posição.
 * Ignora diferenças de espaços e de aspas; se não achar o trecho inteiro, tenta pelo começo dele.
 */
export function findTextRange(editor: Editor, quote: string): { from: number; to: number } | null {
  const normalize = (s: string) => s.replace(/[“”«»]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ");
  const target = normalize(quote).trim();
  if (!target) return null;
  const candidates = [target, target.split(" ").slice(0, 8).join(" ")].filter((t) => t.length >= 8 || t === target);

  for (const needle of candidates) {
    let found: { from: number; to: number } | null = null;
    editor.state.doc.descendants((node, pos) => {
      if (found) return false;
      if (!node.isTextblock) return true;
      // Texto do bloco + mapa de cada caractere (já normalizado) para a posição no documento.
      let text = "";
      const map: number[] = [];
      node.forEach((child, offset) => {
        if (!child.isText) return;
        const raw = child.text ?? "";
        for (let i = 0; i < raw.length; i++) {
          const ch = normalize(raw[i]);
          if (ch === " " && text.endsWith(" ")) continue;
          text += ch;
          map.push(pos + 1 + offset + i);
        }
      });
      const idx = text.indexOf(needle);
      if (idx >= 0) found = { from: map[idx], to: map[idx + needle.length - 1] + 1 };
      return false;
    });
    if (found) return found;
  }
  return null;
}
