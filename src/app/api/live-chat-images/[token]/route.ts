import { findChatImage } from "@/lib/liveChatImages";

type RouteContext = { params: Promise<{ token: string }> };

// 상담원이 보낸 사진 — 로그인 없이 열린다(셀프가이드 고객 화면과 네이버 톡톡 서버가 받아 가야 해서).
// 주소의 토큰(추측할 수 없는 값)을 아는 사람만 열 수 있다. 브라우저에만 하루 캐시하고 CDN 에는 두지 않는다
// (상담을 영구 삭제하면 바로 안 열리게).
export async function GET(_request: Request, context: RouteContext) {
  const { token } = await context.params;
  const image = await findChatImage(token);
  if (!image) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain" } });
  }
  return new Response(image.bytes, {
    headers: {
      "Content-Type": image.contentType,
      "Content-Length": String(image.bytes.byteLength),
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "cross-origin",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
    },
  });
}
