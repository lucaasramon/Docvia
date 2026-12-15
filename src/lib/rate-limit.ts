import "server-only";

/**
 * Limitador simples em memória (janela fixa). Suficiente para uma instância;
 * com várias instâncias, troque por Redis ou pela tabela do banco.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, limit: number) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    return { allowed: true, retryAfterMs: 0 };
  }
  return bucket.count >= limit ? { allowed: false, retryAfterMs: bucket.resetAt - now } : { allowed: true, retryAfterMs: 0 };
}

export function registerHit(key: string, windowMs: number) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) buckets.set(key, { count: 1, resetAt: now + windowMs });
  else bucket.count++;
  // Evita crescer sem limite.
  if (buckets.size > 10_000) for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
}

export function clearHits(key: string) {
  buckets.delete(key);
}
