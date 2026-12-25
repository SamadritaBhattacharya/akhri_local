import "server-only";

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 20;

// In memory, so each server instance counts separately. Enough to slow down abuse.
const hits = new Map<string, { count: number; resetAt: number }>();

export function isRateLimited(ip: string, now = Date.now()): boolean {
  for (const [key, entry] of hits) {
    if (entry.resetAt <= now) hits.delete(key);
  }
  const entry = hits.get(ip) ?? { count: 0, resetAt: now + WINDOW_MS };
  entry.count += 1;
  hits.set(ip, entry);
  return entry.count > MAX_REQUESTS;
}
