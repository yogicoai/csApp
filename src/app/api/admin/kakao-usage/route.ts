import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/adminAuth";
import { isTalkTalkUrl, SWITCH_AT_MAX } from "@/lib/kakaoRoute";
import { kakaoRouteState, saveRouteSettings } from "@/lib/kakaoUsage";

// 카카오 상담톡 사용량 + 홈페이지 카톡 버튼 연결(관리자 전용).
//  GET ?fresh=1 → 톡브릿지에서 바로 다시 읽는다(그 외엔 2분 안 값)
//  PUT → 연결 방식·전환 기준·톡톡 주소 저장
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const fresh = new URL(request.url).searchParams.get("fresh") === "1";
  try {
    return NextResponse.json(await kakaoRouteState({ fresh }), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "사용량을 불러오지 못했어요." }, { status: 500 });
  }
}

const settingsSchema = z.object({
  mode: z.enum(["auto", "kakao", "talktalk"]),
  switchAt: z.number().int().min(0).max(SWITCH_AT_MAX),
  talktalkUrl: z.string().trim().refine(isTalkTalkUrl, "톡톡 주소는 https://talk.naver.com/ 로 시작해야 해요."),
});

export async function PUT(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const parsed = settingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "설정 값을 확인해 주세요." }, { status: 400 });
  }
  try {
    await saveRouteSettings(parsed.data);
    return NextResponse.json(await kakaoRouteState(), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "저장하지 못했어요." }, { status: 500 });
  }
}
