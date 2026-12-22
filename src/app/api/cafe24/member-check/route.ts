import { NextResponse } from "next/server";
import { z } from "zod";
import { isMemberTokenConfigured, verifiedMemberId } from "@/lib/cafe24/memberToken";
import { getClientIp } from "@/lib/ipBlock";
import { rateLimited } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

// 회원 확인 점검(/guide/member-check 화면 전용).
// chatbot.js 가 받은 cafe24 회원 서명이 이 서버에서 확인되는지, 안 되면 왜 안 되는지만 돌려준다.
// 회원 아이디·주문 같은 내용은 돌려주지 않는다.
const schema = z.object({
  memberToken: z.string().trim().min(1).max(4096),
  memberId: z.string().trim().max(80).optional(),
});
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const ip = getClientIp(request) || "unknown";
  if (rateLimited(`member-check:${ip}`, 20, 10 * 60_000)) {
    return NextResponse.json({ error: "확인이 너무 잦아요. 잠시 뒤 다시 해 주세요." }, { status: 429, headers: NO_STORE });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "잘못된 요청이에요." }, { status: 400, headers: NO_STORE });

  if (!isMemberTokenConfigured()) return NextResponse.json({ ok: false, detail: "unconfigured" }, { headers: NO_STORE });
  const result = verifiedMemberId(parsed.data.memberToken, parsed.data.memberId);
  if (!result || !result.ok) {
    return NextResponse.json(
      { ok: false, detail: result?.detail ?? "format", ...(result?.fields ? { fields: result.fields } : {}) },
      { headers: NO_STORE },
    );
  }
  return NextResponse.json({ ok: true, detail: "ok" }, { headers: NO_STORE });
}
