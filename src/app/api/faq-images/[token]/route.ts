import { findFaqImage } from "@/lib/faqImages";

type RouteContext = { params: Promise<{ token: string }> };

// FAQ 답변 사진 — 로그인 없이 열린다(셀프가이드 고객 화면이 보여 줘야 해서). 주소의 토큰을 아는 사람만 열 수 있다.
// 한 번 올린 사진은 내용이 바뀌지 않으므로 브라우저·CDN 에 오래 캐시한다.
export async function GET(_request: Request, context: RouteContext) {
  const { token } = await context.params;
  const image = await findFaqImage(token);
  if (!image) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain" } });
  }
  return new Response(image.bytes, {
    headers: {
      "Content-Type": image.contentType,
      "Content-Length": String(image.bytes.byteLength),
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "cross-origin",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
    },
  });
}
