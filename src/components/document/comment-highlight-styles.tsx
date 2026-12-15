/**
 * Estilos dinâmicos dos trechos comentados: some com o destaque dos comentários resolvidos
 * e reforça o do comentário selecionado. Os ids são cuid (só letras e números).
 */
export function CommentHighlightStyles({ resolvedIds, activeId }: { resolvedIds: string[]; activeId?: string | null }) {
  const safe = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, "");
  const css = [
    ...resolvedIds.map((id) => `.comments-on span[data-comment-id="${safe(id)}"],.comments-on span[data-comment-id="${safe(id)}"]:hover{background:none;border-bottom:none;cursor:text}`),
    activeId ? `.comments-on span[data-comment-id="${safe(activeId)}"]{background:#fcd34d;border-bottom-color:#b45309}` : "",
  ].join("");
  return css ? <style>{css}</style> : null;
}
