// 답변 속 동영상 — 답변에 한 줄로 적은 영상 주소가 고객 화면 그 자리에서 재생된다(브라우저·서버 공용). 두 가지를 받는다.
//  1) 유튜브: youtu.be/<ID>(공유 버튼) · youtube.com/watch?v=<ID> · youtube.com/shorts/<ID> · youtube.com/live/<ID> · youtube.com/embed/<ID>
//     영상은 '일부 공개'로 올린다(비공개 영상은 고객 화면에서 재생되지 않는다).
//  2) 관리 화면 [동영상 넣기]로 올린 영상: '영상: https://<서버>/api/answer-videos/<토큰>' — 원본은 드롭박스 '셀프가이드 영상' 폴더.
const YOUTUBE_ID = /^[A-Za-z0-9_-]{6,20}$/;
const URL_IN_TEXT = /https?:\/\/[^\s]+/g;

export const ANSWER_VIDEO_PATH = "/api/answer-videos/";
export const ANSWER_VIDEO_LABEL = "영상";
export const ANSWER_VIDEO_TOKEN = /^[A-Za-z0-9_-]{16,64}$/;
const ANSWER_VIDEO_PATHNAME = /^\/api\/answer-videos\/[A-Za-z0-9_-]{16,64}$/;

function parseUrl(rawUrl: string) {
  try {
    const url = new URL(rawUrl.replace(/[),.。]+$/g, ""));
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/** 유튜브 영상 주소면 화면에 넣을 embed 주소를, 아니면 "" 를 준다. */
export function youtubeEmbedUrl(rawUrl: string) {
  const url = parseUrl(rawUrl);
  if (!url) return "";
  const host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
  let id = "";
  if (host === "youtu.be") {
    id = url.pathname.split("/")[1] ?? "";
  } else if (host === "youtube.com") {
    id = url.searchParams.get("v") ?? "";
    if (!id) {
      const [, kind = "", value = ""] = url.pathname.split("/");
      if (kind === "shorts" || kind === "live" || kind === "embed") id = value;
    }
  }
  return YOUTUBE_ID.test(id) ? `https://www.youtube.com/embed/${id}` : "";
}

/** 관리 화면에서 올린 영상 주소면 화면에 쓸 주소를, 아니면 "" 를 준다.
 *  어느 서버 주소로 적혀 있어도 지금 서버의 같은 경로로 연다(베타·라이브·새 도메인이 같은 DB 를 쓰므로 — 사진과 같다). */
export function answerVideoSrc(rawUrl: string) {
  const url = parseUrl(rawUrl);
  return url && ANSWER_VIDEO_PATHNAME.test(url.pathname) ? url.pathname : "";
}

export function answerVideoLine(url: string) {
  return `${ANSWER_VIDEO_LABEL}: ${url}`;
}

/** 이 줄이 올린 영상 줄(우리 영상 주소만 있는 줄)인가 — AI 근거에서 사진 줄처럼 잘리지 않게 따로 둔다. */
export function isUploadedVideoLine(line: string) {
  const urls = line.match(URL_IN_TEXT);
  return Boolean(urls && urls.length > 0 && urls.every((url) => answerVideoSrc(url)));
}

/** 답변 글 속 영상 수(유튜브 + 올린 영상) — 관리 화면 미리 보기에 쓴다. */
export function countAnswerVideos(answer: string) {
  return (answer.match(URL_IN_TEXT) ?? []).filter((url) => youtubeEmbedUrl(url) || answerVideoSrc(url)).length;
}
