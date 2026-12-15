/** Seções do documento (h1–h3) com âncoras, para o sumário lateral. */
export type OutlineItem = { level: number; text: string; id: string };

const decode = (s: string) =>
  s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/**
 * Acrescenta id="secao-N" aos títulos do HTML (já sanitizado) e devolve o sumário.
 * Também calcula palavras e tempo estimado de leitura.
 */
export function buildOutline(html: string) {
  const outline: OutlineItem[] = [];
  let n = 0;
  const withIds = html.replace(/<h([1-3])(\s[^>]*)?>([\s\S]*?)<\/h\1>/gi, (_m, level: string, attrs: string | undefined, inner: string) => {
    const text = decode(inner.replace(/<[^>]+>/g, "")).trim();
    if (!text) return `<h${level}${attrs ?? ""}>${inner}</h${level}>`;
    const id = `secao-${++n}`;
    outline.push({ level: Number(level), text, id });
    return `<h${level}${attrs ?? ""} id="${id}">${inner}</h${level}>`;
  });
  const words = decode(html.replace(/<[^>]+>/g, " ")).split(/\s+/).filter(Boolean).length;
  return { html: withIds, outline, words, readingMinutes: Math.max(1, Math.round(words / 200)) };
}
