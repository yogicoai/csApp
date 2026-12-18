import { connectDB } from "@/lib/db";
import {
  type ChatRoute,
  type ChatRouteMode,
  clampSwitchAt,
  decideRoute,
  DEFAULT_TALKTALK_URL,
  isTalkTalkUrl,
  type KakaoUsage,
  parseKakaoUsage,
  trustedUsage,
  USAGE_FRESH_MS,
  usageLevel,
} from "@/lib/kakaoRoute";
import { KakaoRouteSetting } from "@/models/KakaoRouteSetting";

// 카카오 상담톡 사용량(서버 전용) — 톡브릿지 관리 API GET /api/manage/usage(센터 '사용량' 화면과 같은 숫자)를 읽어
// 홈페이지 카톡 버튼을 카카오/네이버 톡톡 중 어디로 보낼지 정하고, 바뀌면 기록한다.
//  KAKAO_TALKBRIDGE_MANAGE_KEY: 톡브릿지 Agent Key 관리에서 권한 '관리 전용'으로 만든 키(blumnb-…). 서버 env 에만 둔다.
//   이 키는 계정의 모든 브랜드 연동 설정을 바꿀 수 있어 이 앱은 사용량 읽기(GET)에만 쓴다. 없으면 사용량을 모르고 카톡은 카카오 그대로.
//  KAKAO_TALKBRIDGE_MANAGE_URL: 기본 https://api.talkbridge.io (시험 때만 바꾼다)

const DEFAULT_MANAGE_URL = "https://api.talkbridge.io";
const EVENTS_KEEP = 30;

export function manageKey() {
  return process.env.KAKAO_TALKBRIDGE_MANAGE_KEY?.trim() ?? "";
}

function manageUrl() {
  return (process.env.KAKAO_TALKBRIDGE_MANAGE_URL?.trim() || DEFAULT_MANAGE_URL).replace(/\/+$/, "");
}

export async function fetchKakaoUsage(now = new Date()): Promise<{ usage: KakaoUsage } | { error: string }> {
  const key = manageKey();
  if (!key) return { error: "관리 전용 키(KAKAO_TALKBRIDGE_MANAGE_KEY)가 없어요." };
  try {
    const response = await fetch(`${manageUrl()}/api/manage/usage`, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 401) return { error: "관리 전용 키가 맞지 않아요(401). 톡브릿지에서 키를 확인해 주세요." };
    if (response.status === 403) return { error: "이 키는 관리 전용 키가 아니에요(403). 권한 '관리 전용'으로 만든 키를 넣어 주세요." };
    if (!response.ok) return { error: `톡브릿지 사용량을 읽지 못했어요(${response.status}).` };
    const usage = parseKakaoUsage(await response.json().catch(() => null), now);
    return usage ? { usage } : { error: "톡브릿지 사용량 응답 형식이 달라요." };
  } catch {
    return { error: "톡브릿지에 연결하지 못했어요. 잠시 후 다시 읽어요." };
  }
}

type SettingDoc = {
  mode?: ChatRouteMode;
  switchAt?: number;
  talktalkUrl?: string;
  usage?: KakaoUsage | null;
  usageError?: string;
  checkedAt?: Date;
  route?: ChatRoute;
  routeChangedAt?: Date;
  events?: Array<{ at: Date; route: string; reason: string; used?: number; included?: number }>;
} | null;

export function routeSettings(doc: SettingDoc) {
  return {
    mode: doc?.mode === "kakao" || doc?.mode === "talktalk" ? doc.mode : ("auto" as ChatRouteMode),
    switchAt: clampSwitchAt(doc?.switchAt),
    talktalkUrl: doc?.talktalkUrl && isTalkTalkUrl(doc.talktalkUrl) ? doc.talktalkUrl : DEFAULT_TALKTALK_URL,
  };
}

function storedUsage(doc: SettingDoc): KakaoUsage | null {
  const usage = doc?.usage;
  if (!usage || typeof usage.used !== "number" || typeof usage.included !== "number" || !usage.fetchedAt) return null;
  return {
    plan: usage.plan ?? "",
    included: usage.included,
    used: usage.used,
    remaining: typeof usage.remaining === "number" ? usage.remaining : Math.max(0, usage.included - usage.used),
    cycleStart: usage.cycleStart ?? "",
    cycleEnd: usage.cycleEnd ?? "",
    fetchedAt: usage.fetchedAt,
  };
}

// 지금 상태 — 사용량이 2분보다 오래됐으면(또는 fresh) 톡브릿지에서 다시 읽고, 연결이 바뀌었으면 기록한다.
export async function kakaoRouteState({ fresh = false, now = new Date() }: { fresh?: boolean; now?: Date } = {}) {
  await connectDB();
  const doc = await KakaoRouteSetting.findById("default").lean<SettingDoc>();
  const settings = routeSettings(doc);
  const configured = Boolean(manageKey());
  let usage = storedUsage(doc);
  let usageError = doc?.usageError ?? "";
  let checkedAt = doc?.checkedAt ?? null;
  let fetched = false;

  if (!configured) {
    usageError = "관리 전용 키(KAKAO_TALKBRIDGE_MANAGE_KEY)가 없어요.";
  } else if (fresh || !checkedAt || now.getTime() - new Date(checkedAt).getTime() > USAGE_FRESH_MS) {
    const result = await fetchKakaoUsage(now);
    if ("usage" in result) {
      usage = result.usage;
      usageError = "";
    } else {
      usageError = result.error;
    }
    checkedAt = now;
    fetched = true;
  }

  const { route, reason } = decideRoute(settings.mode, configured ? usage : null, settings.switchAt, now);
  const previous: ChatRoute = doc?.route === "talktalk" ? "talktalk" : "kakao";
  const changed = previous !== route;
  // 다시 읽었거나 연결이 바뀌었을 때만 저장한다(홈페이지가 부를 때마다 쓰지 않게).
  // 연결이 바뀔 때는 '이전 연결 그대로인 문서'만 고쳐서, 동시에 온 요청이 같은 전환을 두 번 기록하지 않게 한다.
  let saved = doc;
  if (fetched || changed || !doc || (doc.usageError ?? "") !== usageError) {
    const $set = { usage, usageError, checkedAt, route, ...(changed ? { routeChangedAt: now } : {}) };
    const $push = changed
      ? { events: { $each: [{ at: now, route, reason, used: usage?.used, included: usage?.included }], $slice: -EVENTS_KEEP } }
      : undefined;
    if (!doc) {
      saved = await KakaoRouteSetting.findOneAndUpdate(
        { _id: "default" },
        { $set, ...($push ? { $push } : {}) },
        { upsert: true, returnDocument: "after" },
      ).lean<SettingDoc>();
    } else {
      saved =
        (await KakaoRouteSetting.findOneAndUpdate(
          changed ? { _id: "default", route: { $ne: route } } : { _id: "default" },
          { $set, ...($push ? { $push } : {}) },
          { returnDocument: "after" },
        ).lean<SettingDoc>()) ?? (await KakaoRouteSetting.findById("default").lean<SettingDoc>());
    }
  }

  const trusted = configured ? trustedUsage(usage, now) : null;
  return {
    configured,
    settings,
    usage: trusted,
    usageError,
    checkedAt: checkedAt ? new Date(checkedAt).toISOString() : "",
    route,
    reason,
    level: usageLevel(trusted, settings.switchAt),
    routeChangedAt: saved?.routeChangedAt ? new Date(saved.routeChangedAt).toISOString() : "",
    events: (saved?.events ?? [])
      .slice()
      .reverse()
      .slice(0, 10)
      .map((event) => ({
        at: new Date(event.at).toISOString(),
        route: event.route === "talktalk" ? ("talktalk" as const) : ("kakao" as const),
        reason: event.reason,
        used: typeof event.used === "number" ? event.used : null,
        included: typeof event.included === "number" ? event.included : null,
      })),
  };
}

export type KakaoRouteState = Awaited<ReturnType<typeof kakaoRouteState>>;

export async function saveRouteSettings(next: { mode: ChatRouteMode; switchAt: number; talktalkUrl: string }) {
  await connectDB();
  await KakaoRouteSetting.findOneAndUpdate(
    { _id: "default" },
    { $set: { mode: next.mode, switchAt: clampSwitchAt(next.switchAt), talktalkUrl: next.talktalkUrl } },
    { upsert: true },
  );
}
