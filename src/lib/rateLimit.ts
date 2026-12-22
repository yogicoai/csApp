// 가벼운 조회 횟수 제한(서버 한 대 메모리 기준) — 같은 IP 가 짧은 시간에 너무 많이 부르는 것만 막는다.
const buckets = new Map<string, number[]>();

export function rateLimited(key: string, max: number, windowMs: number, now = Date.now()) {
  if (!key) return false;
  const hits = (buckets.get(key) ?? []).filter((at) => now - at < windowMs);
  const limited = hits.length >= max;
  if (!limited) hits.push(now);
  if (buckets.size > 5000) buckets.clear();
  buckets.set(key, hits);
  return limited;
}
