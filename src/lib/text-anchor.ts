/**
 * Âncoras de texto para comentários feitos na visualização (sem alterar o documento).
 * O trecho é guardado com um pedaço do texto anterior e posterior; para reencontrá-lo,
 * a comparação ignora espaços e quebras de linha (o texto copiado da página e o HTML diferem nisso).
 * Só funciona no navegador (usa o DOM).
 */
export type TextAnchor = { quote: string; prefix: string; suffix: string };

const CONTEXT_CHARS = 40;
export const MAX_QUOTE_CHARS = 500;

const strip = (s: string) => s.replace(/\s+/g, "");
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/** Trecho selecionado dentro de `container`, com contexto; null se a seleção estiver fora dele ou vazia. */
export function getSelectionAnchor(container: HTMLElement): (TextAnchor & { rect: DOMRect }) | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) return null;
  const quote = tidy(range.toString());
  if (quote.length < 2) return null;

  const before = document.createRange();
  before.setStart(container, 0);
  before.setEnd(range.startContainer, range.startOffset);
  const after = document.createRange();
  after.setStart(range.endContainer, range.endOffset);
  after.setEnd(container, container.childNodes.length);

  return {
    quote,
    prefix: tidy(before.toString()).slice(-CONTEXT_CHARS),
    suffix: tidy(after.toString()).slice(0, CONTEXT_CHARS),
    rect: range.getBoundingClientRect(),
  };
}

type CharPos = { node: Text; offset: number };

/** Mapa de cada caractere visível (sem espaços) para o nó de texto e a posição dentro dele. */
function indexText(container: HTMLElement) {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let text = "";
  const map: CharPos[] = [];
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const value = node.data;
    for (let i = 0; i < value.length; i++) {
      if (/\s/.test(value[i])) continue;
      text += value[i];
      map.push({ node, offset: i });
    }
  }
  return { text, map };
}

/** Escolhe a ocorrência cujo texto ao redor mais combina com o contexto guardado. */
function bestMatch(text: string, anchor: TextAnchor) {
  const needle = strip(anchor.quote.replace(/\.\.\.$/, ""));
  if (!needle) return -1;
  const prefix = strip(anchor.prefix);
  const suffix = strip(anchor.suffix);
  let best = -1;
  let bestScore = -1;
  for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + 1)) {
    let score = 0;
    const before = text.slice(Math.max(0, at - prefix.length), at);
    const after = text.slice(at + needle.length, at + needle.length + suffix.length);
    for (let i = 1; i <= before.length && before[before.length - i] === prefix[prefix.length - i]; i++) score++;
    for (let i = 0; i < after.length && after[i] === suffix[i]; i++) score++;
    if (score > bestScore) {
      best = at;
      bestScore = score;
    }
  }
  return best < 0 ? -1 : best;
}

/**
 * Envolve o trecho com <span data-comment-id> (um span por nó de texto, para atravessar
 * negrito, links e parágrafos). Devolve false se o trecho não existe mais no texto.
 */
export function highlightAnchor(container: HTMLElement, id: string, anchor: TextAnchor, className?: string) {
  const { text, map } = indexText(container);
  const at = bestMatch(text, anchor);
  if (at < 0) return false;
  const length = strip(anchor.quote.replace(/\.\.\.$/, "")).length;

  // Agrupa por nó de texto: do primeiro ao último caractere do trecho em cada nó.
  const spans = new Map<Text, { start: number; end: number }>();
  for (let i = at; i < at + length; i++) {
    const { node, offset } = map[i];
    const cur = spans.get(node);
    if (!cur) spans.set(node, { start: offset, end: offset + 1 });
    else cur.end = offset + 1;
  }
  // Nos nós do meio, inclui os espaços das pontas (senão o destaque fica "furado" entre palavras).
  const nodes = [...spans.keys()];
  nodes.forEach((node, i) => {
    const r = spans.get(node)!;
    if (i > 0 && /^\s*$/.test(node.data.slice(0, r.start))) r.start = 0;
    if (i < nodes.length - 1 && /^\s*$/.test(node.data.slice(r.end))) r.end = node.data.length;
  });
  for (const [node, { start, end }] of spans) {
    // Não envolve de novo o que já está marcado por este comentário.
    if (node.parentElement?.getAttribute("data-comment-id") === id) continue;
    const middle = node.splitText(start);
    middle.splitText(end - start);
    const span = document.createElement("span");
    span.setAttribute("data-comment-id", id);
    if (className) span.className = className;
    middle.parentNode?.insertBefore(span, middle);
    span.appendChild(middle);
  }
  return true;
}

/** Remove os spans de um comentário (ex.: destaque provisório cancelado), devolvendo o texto original. */
export function removeHighlight(container: HTMLElement, id: string) {
  container.querySelectorAll(`span[data-comment-id="${CSS.escape(id)}"]`).forEach((span) => {
    const parent = span.parentNode;
    if (!parent) return;
    while (span.firstChild) parent.insertBefore(span.firstChild, span);
    parent.removeChild(span);
    parent.normalize();
  });
}
