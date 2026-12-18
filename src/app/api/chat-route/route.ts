import { NextResponse } from "next/server";
import { kakaoRouteState } from "@/lib/kakaoUsage";

// 홈페이지(cafe24) 카톡 버튼이 지금 어디로 갈지 — public/chat-route.js 가 다른 도메인에서 부른다(누구나 읽음).
// 사용량 숫자는 내보내지 않고 연결만 알려 준다. 문제가 생기면 카카오 그대로(버튼을 바꾸지 않음). 1분 캐시.
const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "public, max-age=60, s-maxage=60",
};

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const state = await kakaoRouteState();
    return NextResponse.json(
      state.route === "talktalk" ? { route: "talktalk", url: state.settings.talktalkUrl } : { route: "kakao" },
      { headers: HEADERS },
    );
  } catch {
    return NextResponse.json({ route: "kakao" }, { headers: HEADERS });
  }
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: HEADERS });
}
