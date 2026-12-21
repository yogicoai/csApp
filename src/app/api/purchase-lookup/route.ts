import { NextResponse } from "next/server";
import { z } from "zod";
import { getClientIp, isRequestBlocked } from "@/lib/ipBlock";
import { isPhoneDigits, phoneDigits } from "@/lib/phone";
import { isLookupLocked, lookupPurchases, recordLookupFailure } from "@/lib/purchaseLookup";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// 셀프가이드 '내 제품 찾기' — 이름 + 휴대폰 번호가 같은 주문과 둘 다 맞을 때만 구매 제품과 맞춤 안내를 돌려준다.
// 못 찾으면 번호가 있었는지 없었는지 알려 주지 않고 같은 말로 답한다.
const schema = z.object({
  name: z.string().trim().min(2).max(30),
  phone: z.string().trim().max(20),
});

const NOT_FOUND = "입력한 이름과 휴대폰 번호가 모두 같은 구매 내역을 찾지 못했어요. 주문할 때 적은 이름·번호인지 확인해 주세요.";
const PARTIAL = "지금 일부 구매 내역을 불러오지 못했어요. 잠시 뒤 다시 해 주세요.";
const LOCKED = "여러 번 맞지 않아 잠시 조회를 막았어요. 1시간 뒤에 다시 해 주세요.";

export async function POST(request: Request) {
  if (isRequestBlocked(request)) return NextResponse.json({ error: "조회할 수 없어요." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  const digits = parsed.success ? phoneDigits(parsed.data.phone) : "";
  if (!parsed.success || !/^01\d{8,9}$/.test(digits) || !isPhoneDigits(digits)) {
    return NextResponse.json({ error: "이름과 휴대폰 번호(010으로 시작)를 정확히 넣어 주세요." }, { status: 400 });
  }

  const ip = getClientIp(request);
  try {
    if (await isLookupLocked(ip, digits)) return NextResponse.json({ error: LOCKED }, { status: 429 });
    const result = await lookupPurchases(parsed.data.name, digits);
    if (!result.products.length && result.unavailable.length) {
      // 일부를 못 불러온 채로 비었으면 틀린 시도로 세지 않고 다시 해 달라고 한다.
      return NextResponse.json({ error: PARTIAL, unavailable: result.unavailable }, { status: 503 });
    }
    if (!result.products.length) {
      await recordLookupFailure(ip, digits);
      return NextResponse.json({ error: NOT_FOUND, notFound: true }, { status: 404 });
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/purchase-lookup] 조회 실패", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "지금은 구매 내역을 불러오지 못했어요. 잠시 뒤 다시 해 주세요." }, { status: 502 });
  }
}
