import { NextResponse } from "next/server";
import { z } from "zod";
import { isCafe24Configured } from "@/lib/cafe24/api";
import { DELIVERY_DAYS, memberDeliveryStatuses, verifiedDeliveries } from "@/lib/deliveryLookup";
import { getClientIp } from "@/lib/ipBlock";
import { isPhoneDigits, phoneDigits } from "@/lib/phone";
import { isLookupLocked, recordLookupFailure } from "@/lib/purchaseLookup";

export const dynamic = "force-dynamic";

// 셀프가이드 '실시간 배송조회'(자사몰 iframe).
//  · { memberId }    → 최근 14일 주문의 주문일·배송 상태·상품 수
//  · { name, phone } → 주문자(또는 받는 분) 이름과 휴대폰 번호가 둘 다 맞는 최근 14일 주문의 주문번호·상품명·송장 번호
//    틀린 시도는 '내 제품 찾기'와 같은 기록에 세어, 1시간 안에 같은 IP·같은 번호로 5번 틀리면 잠시 막는다.
const schema = z.object({
  memberId: z.string().trim().max(80).optional(),
  name: z.string().trim().max(30).optional(),
  phone: z.string().trim().max(20).optional(),
});

const NOT_FOUND = `입력한 이름과 휴대폰 번호가 모두 같은 최근 ${DELIVERY_DAYS}일 자사몰 주문을 찾지 못했어요. 주문할 때 적은 이름·번호인지 확인해 주세요.`;
const LOCKED = "여러 번 맞지 않아 잠시 조회를 막았어요. 1시간 뒤에 다시 해 주세요.";
const UNAVAILABLE = "지금은 이름·번호로 확인할 수 없어요. 아래 주문조회 화면에서 확인해 주세요.";
const NO_STORE = { "Cache-Control": "no-store" };

// 회원 ID 조회 횟수 제한(서버 한 대 기준의 가벼운 제한).
const MEMBER_WINDOW_MS = 10 * 60_000;
const MEMBER_MAX = 30;
const memberHits = new Map<string, number[]>();
function memberLimited(ip: string) {
  if (!ip) return false;
  const now = Date.now();
  const hits = (memberHits.get(ip) ?? []).filter((at) => now - at < MEMBER_WINDOW_MS);
  const limited = hits.length >= MEMBER_MAX;
  if (!limited) hits.push(now);
  if (memberHits.size > 5000) memberHits.clear();
  memberHits.set(ip, hits);
  return limited;
}

export async function POST(request: Request) {
  if (!isCafe24Configured()) {
    return NextResponse.json({ error: "Cafe24 연동이 설정되어 있지 않습니다. 관리자에게 문의해 주세요." }, { status: 503 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "잘못된 요청이에요." }, { status: 400 });
  const { memberId, name, phone } = parsed.data;
  const ip = getClientIp(request);

  try {
    if (name || phone) {
      const digits = phoneDigits(phone);
      if (!name || name.length < 2 || !/^01\d{8,9}$/.test(digits) || !isPhoneDigits(digits)) {
        return NextResponse.json({ error: "주문자 이름과 휴대폰 번호(010으로 시작)를 정확히 넣어 주세요." }, { status: 400 });
      }
      if (await isLookupLocked(ip, digits)) return NextResponse.json({ error: LOCKED }, { status: 429 });
      const orders = await verifiedDeliveries(name, digits);
      if (!orders) return NextResponse.json({ error: UNAVAILABLE }, { status: 503 });
      if (!orders.length) {
        await recordLookupFailure(ip, digits);
        return NextResponse.json({ error: NOT_FOUND, notFound: true }, { status: 404 });
      }
      return NextResponse.json({ mode: "verified", orders }, { headers: NO_STORE });
    }

    if (!memberId) return NextResponse.json({ error: "로그인한 회원 정보가 없어요." }, { status: 400 });
    if (memberLimited(ip)) {
      return NextResponse.json({ error: "조회가 너무 잦아요. 잠시 뒤 다시 해 주세요." }, { status: 429 });
    }
    const orders = await memberDeliveryStatuses(memberId);
    return NextResponse.json({ mode: "member", orders }, { headers: NO_STORE });
  } catch (error) {
    console.error("[api/cafe24/shipment] 조회 실패", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "배송 조회 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요." }, { status: 502 });
  }
}
