import { htmlToText } from "./html";

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/** Blocos de texto (parágrafos, títulos, itens de lista, células) do HTML salvo — que é sempre sanitizado. */
export function blocks(html: string): string[] {
  const out: string[] = [];
  const re = /<(p|h[1-6]|li|td|th|pre|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const text = tidy(htmlToText(m[2]));
    if (text) out.push(text);
  }
  return out;
}

/** Semelhança entre dois textos (0 a 1) pelas palavras em comum: tolera pequenas edições. */
function similarity(a: string, b: string) {
  if (a === b) return 1;
  const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
  const wa = words(a);
  const wb = new Set(words(b));
  if (!wa.length || !wb.size) return 0;
  const common = wa.filter((w) => wb.has(w)).length;
  return (2 * common) / (wa.length + wb.size);
}

function bestMatch(target: string, candidates: string[]) {
  let best: string | null = null;
  let score = 0;
  for (const c of candidates) {
    const s = similarity(target, c);
    if (s > score) {
      score = s;
      best = c;
    }
  }
  return score >= 0.5 ? best : null;
}


type TraceVersion = { contentHtml: string | null };

/**
 * Acompanha um parágrafo pelas versões (da mais antiga para a mais nova).
 * Devolve, para cada versão, o texto do parágrafo nela (ou null se ainda não existia).
 * Anda de trás para a frente: cada versão é comparada com o texto na versão seguinte,
 * assim o rastro continua mesmo quando o parágrafo foi reescrito aos poucos.
 */
export function traceParagraph(versions: TraceVersion[], text: string): (string | null)[] {
  let current = tidy(text);
  const found: (string | null)[] = new Array(versions.length).fill(null);
  for (let i = versions.length - 1; i >= 0; i--) {
    const match = bestMatch(current, blocks(versions[i].contentHtml ?? ""));
    found[i] = match;
    if (!match) break;
    current = match;
  }
  return found;
}
