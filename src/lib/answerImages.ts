// FAQ·고객 사례 답변 안의 사진 — 답변 글에 '사진: <주소>' 한 줄로 적는다(브라우저·서버 공용).
//  - FAQ 관리에서 올린 사진: https://<서버>/api/faq-images/<토큰> (앱 DB 에 보관, 기간 없음)
//  - 다른 곳(cafe24 FTP 등)에 올린 사진: https://….jpg|jpeg|png|gif|webp
// 예전 화면(사진을 모르는 버전)에서도 '사진 보러가기' 버튼으로 열리도록 전체 주소 + '사진:' 이름표를 쓴다.
export const FAQ_IMAGE_PATH = "/api/faq-images/";
export const FAQ_IMAGE_LABEL = "사진";

const FAQ_IMAGE_PATHNAME = /^\/api\/faq-images\/[A-Za-z0-9_-]{16,64}$/;
const IMAGE_EXTENSION = /\.(jpe?g|png|gif|webp)$/i;
const URL_IN_LINE = /https?:\/\/[^\s]+/g;

/** 답변 글 속 주소가 사진이면 화면에 쓸 주소를, 아니면 "" 를 준다.
 *  우리 FAQ 사진은 어느 서버 주소로 적혀 있어도 지금 서버의 같은 경로로 연다(베타·라이브·새 도메인이 같은 DB 를 쓰므로). */
export function answerImageSrc(rawUrl: string) {
  let url: URL;
  try {
    url = new URL(rawUrl.replace(/[),.。]+$/g, ""));
  } catch {
    return "";
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return "";
  if (FAQ_IMAGE_PATHNAME.test(url.pathname)) return url.pathname;
  if (url.protocol === "https:" && IMAGE_EXTENSION.test(url.pathname)) return url.href;
  return "";
}

export function faqImageLine(url: string) {
  return `${FAQ_IMAGE_LABEL}: ${url}`;
}

/** 이 줄이 사진 줄(사진 주소만 있는 줄)인가 */
export function isImageLine(line: string) {
  const urls = line.match(URL_IN_LINE);
  return Boolean(urls && urls.length > 0 && urls.every((url) => answerImageSrc(url)));
}

/** 답변을 글과 사진 줄로 나눈다 — AI 근거에 넣을 때 긴 답변을 잘라도 사진 줄은 남기려고 쓴다. */
export function splitAnswerImages(answer: string) {
  const text: string[] = [];
  const images: string[] = [];
  for (const line of answer.split("\n")) {
    if (isImageLine(line)) images.push(line.trim());
    else text.push(line);
  }
  return { text: text.join("\n").trim(), images };
}

export function countAnswerImages(answer: string) {
  return splitAnswerImages(answer).images.length;
}
