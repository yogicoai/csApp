import { NextResponse } from "next/server";
import { z } from "zod";
import { isCafe24Configured } from "@/lib/cafe24/api";
import { verifiedMemberId } from "@/lib/cafe24/memberToken";
import { getClientIp } from "@/lib/ipBlock";
import { isPhoneDigits, phoneDigits } from "@/lib/phone";
import { isLookupLocked, lookupMemberPurchases, lookupPurchases, recordLookupFailure } from "@/lib/purchaseLookup";
import { rateLimited } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// 셀프가이드 '내 제품 찾기'
//  · { name, phone } → 이름 + 휴대폰 번호가 같은 주문과 둘 다 맞을 때만 구매 제품과 맞춤 안내.
//    못 찾으면 번호가 있었는지 없었는지 알려 주지 않고 같은 말로 답한다.
//  · { memberToken, memberId } → cafe24 서명으로 확인한 자사몰 로그인 회원의 구매 제품과 맞춤 안내(이름·번호 입력 없이).
//    서명이 없거나 안 맞으면 401(code MEMBER_UNVERIFIED), 오래됐으면 401(code MEMBER_TOKEN_EXPIRED) — 화면은 이름·번호 확인으로 간다.
const schema = z.object({
  name: z.string().trim().max(30).optional(),
  phone: z.string().trim().max(20).optional(),
  memberToken: z.string().trim().max(4096).optional(),
  memberId: z.string().trim().max(80).optional(),
  channel: z.string().trim().max(30).regex(/^[a-z0-9-]*$/).optional(),
});

const NOT_FOUND = "입력한 이름과 휴대폰 번호가 모두 같은 구매 내역을 찾지 못했어요. 주문할 때 적은 이름·번호인지 확인해 주세요.";
const MEMBER_NOT_FOUND = "로그인한 회원 정보로 찾은 최근 3년 구매 내역이 없어요. 다른 이름·번호로 주문하셨다면 아래에서 찾아 주세요.";
const MEMBER_UNVERIFIED = "로그인한 회원인지 확인하지 못했어요. 주문할 때 적은 이름과 휴대폰 번호로 찾아 주세요.";
const PARTIAL = "지금 일부 구매 내역을 불러오지 못했어요. 잠시 뒤 다시 해 주세요.";
const LOCKED = "여러 번 맞지 않아 잠시 조회를 막았어요. 1시간 뒤에 다시 해 주세요.";
const TOO_OFTEN = "조회가 너무 잦아요. 잠시 뒤 다시 해 주세요.";
const FAILED = "지금은 구매 내역을 불러오지 못했어요. 잠시 뒤 다시 해 주세요.";
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "잘못된 요청이에요." }, { status: 400 });
  const { name, phone, memberToken, memberId } = parsed.data;
  const channel = parsed.data.channel || "ownmall";
  const ip = getClientIp(request);

  if (memberToken && !name && !phone) {
    const token = verifiedMemberId(memberToken, memberId);
    if (!token?.ok || !isCafe24Configured()) {
      const expired = token && !token.ok && token.reason === "expired";
      return NextResponse.json(
        { error: MEMBER_UNVERIFIED, code: expired ? "MEMBER_TOKEN_EXPIRED" : "MEMBER_UNVERIFIED" },
        { status: 401 },
      );
    }
    if (rateLimited(`purchase-member:${ip}`, 10, 10 * 60_000)) return NextResponse.json({ error: TOO_OFTEN }, { status: 429 });
    try {
      const result = await lookupMemberPurchases(token.memberId, channel);
      if (!result.products.length && result.unavailable.length) {
        return NextResponse.json({ error: PARTIAL, unavailable: result.unavailable }, { status: 503 });
      }
      if (!result.products.length) return NextResponse.json({ error: MEMBER_NOT_FOUND, notFound: true }, { status: 404 });
      return NextResponse.json({ ...result, via: "member" }, { headers: NO_STORE });
    } catch (error) {
      console.error("[api/purchase-lookup] 회원 조회 실패", error instanceof Error ? error.message : error);
      return NextResponse.json({ error: FAILED }, { status: 502 });
    }
  }

  const digits = phoneDigits(phone);
  if (!name || name.length < 2 || !/^01\d{8,9}$/.test(digits) || !isPhoneDigits(digits)) {
    return NextResponse.json({ error: "이름과 휴대폰 번호(010으로 시작)를 정확히 넣어 주세요." }, { status: 400 });
  }

  try {
    if (await isLookupLocked(ip, digits)) return NextResponse.json({ error: LOCKED }, { status: 429 });
    const result = await lookupPurchases(name, digits, channel);
    if (!result.products.length && result.unavailable.length) {
      // 일부를 못 불러온 채로 비었으면 틀린 시도로 세지 않고 다시 해 달라고 한다.
      return NextResponse.json({ error: PARTIAL, unavailable: result.unavailable }, { status: 503 });
    }
    if (!result.products.length) {
      await recordLookupFailure(ip, digits);
      return NextResponse.json({ error: NOT_FOUND, notFound: true }, { status: 404 });
    }
    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    console.error("[api/purchase-lookup] 조회 실패", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: FAILED }, { status: 502 });
  }
}
