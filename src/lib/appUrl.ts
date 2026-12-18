// 이 앱(서버)의 주소 — 밖에 붙여 넣거나 밖으로 보내는 주소는 늘 여기서 만든다.
//  (홈페이지 cafe24 설치 코드·복사하는 팝업 HTML, 답변에 넣는 사진·영상 줄, 네이버 톡톡이 받아 가는 사진 주소)
// 이 PC(localhost)에서 관리 화면을 열어도 고객·외부 서버가 열 수 있는 서버 주소가 들어가야 하기 때문이다.
// 서버(배포된 앱)에서 열면 접속한 주소를 그대로 쓴다. 앱 도메인을 바꾸면 이 값도 바꾼다.
export const APP_URL = "https://cscom-two.vercel.app";

const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/i;
const LOCAL_ORIGIN_IN_TEXT = /https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?(?=\/)/gi;

/** 이 PC 주소인가(localhost·127.0.0.1·[::1]) */
export function isLocalOrigin(origin: string) {
  return LOCAL_ORIGIN.test(origin.trim());
}

/** 밖에 내보낼 주소의 앞부분 — 이 PC 주소(또는 아직 모르면)는 앱 서버 주소로 */
export function shareOrigin(origin: string) {
  const trimmed = origin.trim().replace(/\/+$/, "");
  return !trimmed || isLocalOrigin(trimmed) ? APP_URL : trimmed;
}

/** 글·HTML 안의 이 PC 주소를 앱 서버 주소로 바꾼다(복사해서 밖에 붙여 넣을 때) */
export function shareText(text: string) {
  return text.replace(LOCAL_ORIGIN_IN_TEXT, APP_URL);
}
