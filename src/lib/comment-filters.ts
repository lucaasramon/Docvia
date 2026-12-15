/**
 * Filtros de comentários (usados na barra lateral e na aba Comentários do documento).
 * Só lógica pura: funciona no navegador e no servidor.
 */
export type FilterableComment = {
  id: string;
  body: string;
  quote?: string | null;
  resolved: boolean;
  aiGenerated?: boolean;
  suggestion?: string | null;
  createdAt: string;
  author: string;
  authorId?: string;
  versionLabel: string | null;
  replies?: { body: string; author: string; authorId: string; createdAt: string }[];
};

export type CommentFilters = {
  q: string;
  author: string; // "" = todos; senão o nome de quem fez o comentário
  status: "open" | "resolved" | "all";
  kind: "all" | "anchored" | "general" | "suggestion" | "ai";
  reply: "all" | "unanswered" | "awaiting_me" | "mentions_me";
  version: string; // "" = todas
  sort: "recent" | "oldest" | "activity" | "replies";
};

export const DEFAULT_FILTERS: CommentFilters = { q: "", author: "", status: "open", kind: "all", reply: "all", version: "", sort: "recent" };

const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Data da última mensagem da conversa (comentário ou resposta). */
export function lastActivity(c: FilterableComment) {
  return [c.createdAt, ...(c.replies ?? []).map((r) => r.createdAt)].sort().at(-1)!;
}

/** Quem falou por último na conversa. */
export function lastSpeakerId(c: FilterableComment) {
  const last = (c.replies ?? []).at(-1);
  return last ? last.authorId : c.authorId;
}

/** Comentário em aberto cuja última mensagem não é sua: está esperando a sua resposta. */
export function awaitingReplyFrom(c: FilterableComment, userId: string) {
  return !c.resolved && lastSpeakerId(c) !== userId;
}

export function applyCommentFilters<T extends FilterableComment>(comments: T[], f: CommentFilters, ctx: { userId: string; userName: string }) {
  const term = normalize(f.q.trim());
  const mention = normalize(`@${ctx.userName}`);
  const list = comments.filter((c) => {
    if (f.status === "open" && c.resolved) return false;
    if (f.status === "resolved" && !c.resolved) return false;
    if (f.author && c.author !== f.author) return false;
    if (f.version && c.versionLabel !== f.version) return false;
    if (f.kind === "anchored" && !c.quote) return false;
    if (f.kind === "general" && c.quote) return false;
    if (f.kind === "suggestion" && !c.suggestion) return false;
    if (f.kind === "ai" && !c.aiGenerated) return false;
    if (f.reply === "unanswered" && (c.replies?.length ?? 0) > 0) return false;
    if (f.reply === "awaiting_me" && !awaitingReplyFrom(c, ctx.userId)) return false;
    const all = normalize([c.body, c.quote ?? "", c.suggestion ?? "", c.author, ...(c.replies ?? []).flatMap((r) => [r.body, r.author])].join(" "));
    if (f.reply === "mentions_me" && !all.includes(mention)) return false;
    if (term && !all.includes(term)) return false;
    return true;
  });
  const by = {
    recent: (a: T, b: T) => b.createdAt.localeCompare(a.createdAt),
    oldest: (a: T, b: T) => a.createdAt.localeCompare(b.createdAt),
    activity: (a: T, b: T) => lastActivity(b).localeCompare(lastActivity(a)),
    replies: (a: T, b: T) => (b.replies?.length ?? 0) - (a.replies?.length ?? 0),
  }[f.sort];
  return [...list].sort(by);
}

/** Números para o topo da lista. */
export function commentStats(comments: FilterableComment[], userId: string) {
  return {
    total: comments.length,
    open: comments.filter((c) => !c.resolved).length,
    resolved: comments.filter((c) => c.resolved).length,
    unanswered: comments.filter((c) => !c.resolved && !(c.replies?.length ?? 0)).length,
    awaitingMe: comments.filter((c) => awaitingReplyFrom(c, userId)).length,
    people: new Set(comments.flatMap((c) => [c.author, ...(c.replies ?? []).map((r) => r.author)])).size,
  };
}

export function countActiveFilters(f: CommentFilters) {
  return (Object.keys(DEFAULT_FILTERS) as (keyof CommentFilters)[]).filter((k) => k !== "sort" && f[k] !== DEFAULT_FILTERS[k]).length;
}
