import { answerVideoPlayLink } from "@/lib/answerVideoStore";

type RouteContext = { params: Promise<{ token: string }> };

const NO_STORE = { "Cache-Control": "no-store", "Content-Type": "text/plain" };

// 답변 영상 — 로그인 없이 열린다(셀프가이드 고객 화면이 보여 줘야 해서). 주소의 토큰을 아는 사람만 열 수 있다.
// 영상 내용은 우리 서버를 거치지 않고 드롭박스 임시 재생 주소(4시간)로 넘긴다(공개 공유 링크 없음, 서버 요청 크기·시간 제한 없음).
export async function GET(_request: Request, context: RouteContext) {
  const { token } = await context.params;
  let link: string | null;
  try {
    link = await answerVideoPlayLink(token);
  } catch (error) {
    console.warn("[answer-video] 재생 주소 실패", error);
    return new Response("Unavailable", { status: 502, headers: NO_STORE });
  }
  if (!link) return new Response("Not found", { status: 404, headers: NO_STORE });
  return new Response(null, {
    status: 302,
    headers: {
      Location: link,
      "Cache-Control": "private, max-age=600",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
    },
  });
}
