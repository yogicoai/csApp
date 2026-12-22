// 자사몰 로그인 회원 확인(서버 전용).
// 홈페이지의 chatbot.js 가 cafe24 Front SDK `CAFE24API.getEncryptedMemberId(앱 키)` 로 받은 값(JWT, HS512)을
// 셀프가이드 iframe 에 넘기고, 셀프가이드가 조회 요청에 붙여 보낸다. 서버는 앱의 Service Key 로 서명을 확인해
// 맞을 때만 그 회원 아이디를 믿는다(브라우저가 넘긴 회원 아이디만으로는 본인인지 알 수 없어서).
//  CAFE24_SERVICE_KEY: cafe24 개발자센터 → Apps → 개발 정보 → 인증 정보 → Service Key. 서버 env 에만 둔다.
//  키가 없거나 서명이 안 맞으면 확인 안 된 것으로 보고, 화면은 예전처럼 이름·휴대폰 번호 확인으로 간다.
import { createHmac, timingSafeEqual } from "node:crypto";

export const MEMBER_TOKEN_MAX_AGE_SEC = 60 * 60; // 받은 지 1시간 안의 값만 쓴다(chatbot.js 는 20분마다 새로 받는다)
const FUTURE_SKEW_SEC = 5 * 60;
// 회원 아이디가 들어 있는 칸 — cafe24 문서 예시는 앞부분(iat)만 보여 줘서 흔히 쓰는 이름을 차례로 본다.
const MEMBER_FIELDS = ["member_id", "memberId", "mid", "user_id", "sub"] as const;

// 확인이 안 된 까닭(점검 화면 /guide/member-check 에서 보여 줌) — 값은 담지 않고, 회원 칸을 못 찾았을 때만 칸 이름을 담는다.
export type MemberTokenDetail =
  | "unconfigured" // 서버에 CAFE24_SERVICE_KEY 가 없음
  | "format" // JWT 모양이 아님
  | "alg" // HS512 가 아님
  | "signature" // 서버 키와 서명이 안 맞음(다른 앱의 Service Key)
  | "payload" // 내용을 읽을 수 없음
  | "no-member" // 회원 아이디 칸을 못 찾음
  | "no-iat" // 받은 시각이 없거나 미래
  | "expired" // 1시간 지남
  | "mismatch"; // 화면이 보낸 회원 아이디와 다름

export type MemberTokenResult =
  | { ok: true; memberId: string }
  | { ok: false; reason: "unconfigured" | "invalid" | "expired"; detail: MemberTokenDetail; fields?: string[] };

const fail = (detail: MemberTokenDetail, fields?: string[]): MemberTokenResult => ({
  ok: false,
  reason: detail === "unconfigured" ? "unconfigured" : detail === "expired" ? "expired" : "invalid",
  detail,
  ...(fields ? { fields } : {}),
});

function serviceKey() {
  return process.env.CAFE24_SERVICE_KEY?.trim() ?? "";
}

export function isMemberTokenConfigured() {
  return Boolean(serviceKey());
}

// cafe24 예시(PHP hash_hmac)는 키 문자열을 그대로 쓴다. 키가 base64 모양이면 풀어서도 한 번 맞춰 본다.
function keyCandidates(key: string) {
  const keys = [Buffer.from(key, "utf8")];
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(key) && key.length % 4 === 0) {
    const decoded = Buffer.from(key, "base64");
    if (decoded.length >= 16) keys.push(decoded);
  }
  return keys;
}

function decodeJson(part: string): unknown {
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function toSeconds(value: unknown) {
  const number = typeof value === "number" ? value : typeof value === "string" && /^\d+(\.\d+)?$/.test(value) ? Number(value) : NaN;
  if (!Number.isFinite(number) || number <= 0) return null;
  return number > 1e12 ? number / 1000 : number; // 밀리초로 오면 초로
}

let warnedFields = false;

export function verifyMemberToken(token: string, nowMs = Date.now(), key = serviceKey()): MemberTokenResult {
  if (!key) return fail("unconfigured");
  const parts = token.trim().split(".");
  if (parts.length !== 3 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) return fail("format");
  const [head, body, signature] = parts;

  const header = decodeJson(head) as { alg?: unknown } | null;
  if (!header || header.alg !== "HS512") return fail("alg");

  const given = Buffer.from(signature, "base64url");
  const signed = keyCandidates(key).some((candidate) => {
    const expected = createHmac("sha512", candidate).update(`${head}.${body}`).digest();
    return expected.length === given.length && timingSafeEqual(expected, given);
  });
  if (!signed) return fail("signature");

  const payload = decodeJson(body);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return fail("payload");
  const claims = payload as Record<string, unknown>;
  const memberId = MEMBER_FIELDS.map((field) => claims[field]).find(
    (value): value is string => typeof value === "string" && value.trim().length > 0,
  );
  if (!memberId || memberId.trim().length > 80) {
    if (!warnedFields) {
      warnedFields = true;
      // 칸 이름만 남긴다(값은 남기지 않음) — cafe24 가 다른 이름을 쓰면 여기서 알 수 있다.
      console.warn("[cafe24 회원 확인] 회원 아이디 칸을 찾지 못했어요. 칸:", Object.keys(claims).join(","));
    }
    return fail("no-member", Object.keys(claims).slice(0, 20).map((name) => name.slice(0, 40)));
  }

  const nowSec = nowMs / 1000;
  const issuedAt = toSeconds(claims.iat);
  if (issuedAt === null || issuedAt > nowSec + FUTURE_SKEW_SEC) return fail("no-iat");
  const expiresAt = toSeconds(claims.exp);
  if (nowSec - issuedAt > MEMBER_TOKEN_MAX_AGE_SEC || (expiresAt !== null && expiresAt < nowSec)) {
    return fail("expired");
  }
  return { ok: true, memberId: memberId.trim() };
}

// 화면이 함께 보낸 회원 아이디(cafe24 SDK 로 읽은 값)가 있으면 서명 속 아이디와 같아야 한다.
export function verifiedMemberId(token: string | undefined, claimedMemberId?: string): MemberTokenResult | null {
  if (!token) return null;
  const result = verifyMemberToken(token);
  if (!result.ok) return result;
  const claimed = claimedMemberId?.trim();
  if (claimed && claimed.toLowerCase() !== result.memberId.toLowerCase()) return fail("mismatch");
  return result;
}
