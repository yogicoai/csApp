// 카카오 상담톡 사용량 → 홈페이지 카톡 버튼 연결(카카오 / 네이버 톡톡) 규칙. 서버·화면 공용(계산만, DB·네트워크 없음).
//  톡브릿지 Pro 100 은 결제 주기마다 100건(하루 고객 1명 = 1건)이고, 다 쓰면 새 상담이 막힌다.
//  그래서 남은 건수가 '전환 기준' 이하가 되면 홈페이지 카톡 버튼을 네이버 톡톡으로 돌리고,
//  결제 주기가 바뀌어(재충전) 남은 건수가 늘면 다시 카카오로 돌린다.
//  카카오 채널을 직접 찾아 들어오는 고객(홈페이지 밖)은 바꿀 수 없다 — 그 고객은 톡브릿지가 다 쓴 뒤 새 상담을 받지 않는다.

export type ChatRouteMode = "auto" | "kakao" | "talktalk";
export type ChatRoute = "kakao" | "talktalk";
export type UsageLevel = "unknown" | "ok" | "warn" | "switch" | "empty";

export const CHAT_ROUTE_MODES: Array<{ key: ChatRouteMode; label: string }> = [
  { key: "auto", label: "자동(남은 건수 보고)" },
  { key: "kakao", label: "항상 카카오" },
  { key: "talktalk", label: "항상 네이버 톡톡" },
];

// 남은 건수가 이 수 이하이면 톡톡으로 — 오늘 이미 상담 중인 고객이 같은 날 다시 와도 건수가 늘지 않으니 작게 둔다.
export const DEFAULT_SWITCH_AT = 3;
export const SWITCH_AT_MAX = 50;
// 이만큼 쓰면 '곧 전환' 알림(톡브릿지도 80% 에 대표 이메일로 알린다)
export const WARN_RATIO = 0.8;
// 사용량을 다시 읽는 간격 · 마지막으로 읽은 값을 믿는 시간(그 뒤에도 못 읽으면 카카오로 둔다)
export const USAGE_FRESH_MS = 2 * 60_000;
export const USAGE_TRUST_MS = 12 * 60 * 60_000;

// 홈페이지에서 톡톡으로 보낼 주소 — 요기보 Yogibo(네이버페이, WC4U67) 상담 창. 관리 화면에서 바꿀 수 있다.
export const DEFAULT_TALKTALK_URL = "https://talk.naver.com/ct/WC4U67";

// 관리 화면에서 사용량을 다시 읽거나 설정을 저장하면 사이드바 표시도 바로 다시 읽게 하는 이벤트
export const KAKAO_USAGE_CHANGED_EVENT = "cs:kakao-usage-changed";

// 사이드바 알림 — 같은 결제 주기에서 같은 단계는 한 번만 알린다(warn → switch → empty 로 올라갈 때)
export const LEVEL_RANK: Record<UsageLevel, number> = { unknown: 0, ok: 0, warn: 1, switch: 2, empty: 3 };

export type KakaoUsage = {
  plan: string;
  included: number;
  used: number;
  remaining: number;
  cycleStart: string; // ISO(UTC)
  cycleEnd: string; // ISO(UTC) — 다음 결제일(재충전)
  fetchedAt: string; // ISO — 이 앱이 읽은 때
};

export function isTalkTalkUrl(value: string) {
  return /^https:\/\/talk\.naver\.com\/[A-Za-z0-9_\-/?=&.%]{2,200}$/.test(value);
}

export function clampSwitchAt(value: unknown) {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : DEFAULT_SWITCH_AT;
  return Math.min(SWITCH_AT_MAX, Math.max(0, n));
}

const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null);
const iso = (value: unknown) => (typeof value === "string" && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : "");

// GET /api/manage/usage 응답 → 필요한 것만(형식이 다르면 null)
export function parseKakaoUsage(body: unknown, fetchedAt: Date): KakaoUsage | null {
  if (!body || typeof body !== "object") return null;
  const data = body as { ok?: unknown; plan?: { name?: unknown }; cycle?: { start?: unknown; end?: unknown }; usage?: Record<string, unknown> };
  if (data.ok !== true || !data.usage) return null;
  const included = count(data.usage.included);
  const used = count(data.usage.used);
  if (included === null || used === null) return null;
  const remaining = count(data.usage.remaining) ?? Math.max(0, included - used);
  return {
    plan: typeof data.plan?.name === "string" ? data.plan.name.slice(0, 40) : "",
    included,
    used,
    remaining,
    cycleStart: iso(data.cycle?.start),
    cycleEnd: iso(data.cycle?.end),
    fetchedAt: fetchedAt.toISOString(),
  };
}

// 쓸 수 있는 사용량인가 — 너무 오래됐거나(읽기가 계속 실패) 결제 주기가 이미 끝났으면(재충전됐을 것) 믿지 않는다.
export function trustedUsage(usage: KakaoUsage | null, now: Date) {
  if (!usage) return null;
  if (now.getTime() - Date.parse(usage.fetchedAt) > USAGE_TRUST_MS) return null;
  if (usage.cycleEnd && Date.parse(usage.cycleEnd) <= now.getTime()) return null;
  return usage;
}

export function usageLevel(usage: KakaoUsage | null, switchAt: number): UsageLevel {
  if (!usage) return "unknown";
  if (usage.remaining <= 0) return "empty";
  if (usage.remaining <= switchAt) return "switch";
  if (usage.included > 0 && usage.used >= usage.included * WARN_RATIO) return "warn";
  return "ok";
}

export type RouteReason = "manual" | "low" | "ok" | "unknown";

export function decideRoute(mode: ChatRouteMode, usage: KakaoUsage | null, switchAt: number, now: Date): { route: ChatRoute; reason: RouteReason } {
  if (mode === "kakao") return { route: "kakao", reason: "manual" };
  if (mode === "talktalk") return { route: "talktalk", reason: "manual" };
  const trusted = trustedUsage(usage, now);
  if (!trusted) return { route: "kakao", reason: "unknown" };
  return trusted.remaining <= switchAt ? { route: "talktalk", reason: "low" } : { route: "kakao", reason: "ok" };
}

// 한국 시간 "1월 7일(목) 15:23"
export function kstDateTimeLabel(isoText: string) {
  const time = Date.parse(isoText);
  if (!Number.isFinite(time)) return "";
  const kst = new Date(time + 9 * 3600e3);
  const day = "일월화수목금토"[kst.getUTCDay()];
  const two = (n: number) => String(n).padStart(2, "0");
  return `${kst.getUTCMonth() + 1}월 ${kst.getUTCDate()}일(${day}) ${two(kst.getUTCHours())}:${two(kst.getUTCMinutes())}`;
}

// 사이드바·알림에 쓰는 한 줄
export function usageSummary(usage: KakaoUsage | null, route: ChatRoute) {
  if (!usage) return route === "talktalk" ? "홈페이지 카톡 → 톡톡" : "";
  const base = `${usage.used}/${usage.included}`;
  return route === "talktalk" ? `${base} · 톡톡 전환 중` : base;
}
