import "server-only";
import sanitizeHtml from "sanitize-html";

/** Remove scripts/atributos perigosos do HTML gerado pelo editor antes de salvar. */
export function sanitizeDocumentHtml(html: string) {
  return sanitizeHtml(html, {
    allowedTags: [
      "h1", "h2", "h3", "h4", "p", "br", "hr", "blockquote", "pre", "code",
      "strong", "b", "em", "i", "u", "s", "mark", "span", "sub", "sup",
      "ul", "ol", "li", "a", "img",
      "table", "thead", "tbody", "tr", "th", "td", "colgroup", "col",
    ],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "title", "width", "height"],
      th: ["colspan", "rowspan", "colwidth", "style"],
      td: ["colspan", "rowspan", "colwidth", "style"],
      col: ["style"],
      mark: ["data-color", "style"],
      span: ["style", "data-comment-id"],
      p: ["style"],
      h1: ["style"], h2: ["style"], h3: ["style"], h4: ["style"],
      ol: ["start", "type"],
      li: ["data-checked"],
    },
    allowedStyles: {
      "*": {
        "text-align": [/^(left|right|center|justify)$/],
        color: [/^#[0-9a-f]{3,8}$/i, /^rgb\(/],
        "background-color": [/^#[0-9a-f]{3,8}$/i, /^rgb\(/],
        "font-size": [/^\d+(\.\d+)?(px|pt|em|rem)$/],
        "font-family": [/^[\w\s,"'-]+$/],
        width: [/^\d+(\.\d+)?(px|%)$/],
        "min-width": [/^\d+(\.\d+)?(px|%)$/],
      },
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["http", "https", "data"] },
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer" }),
    },
  });
}

/** Extrai texto puro (com quebras de linha por bloco) — usado em busca e comparação de versões. */
export function htmlToText(html: string) {
  const withBreaks = html
    .replace(/<\/(p|h[1-6]|li|tr|blockquote|pre)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(td|th)>/gi, "\t");
  const text = sanitizeHtml(withBreaks, { allowedTags: [], allowedAttributes: {} });
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
