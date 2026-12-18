/* 요기보 홈페이지 카톡 버튼 → 카카오 상담톡 / 네이버 톡톡 전환
 * 카카오 상담톡(톡브릿지) 이번 결제 주기 건수가 거의 다 차면 CS 앱이 연결을 '톡톡'으로 바꾸고,
 * 이 스크립트가 홈페이지의 카카오 채팅 링크(pf.kakao.com) 클릭을 네이버 톡톡 상담 창으로 돌린다.
 * 다시 충전되면(결제 주기 바뀜) 카카오 그대로 둔다. 연결을 못 읽으면 아무것도 바꾸지 않는다.
 * 설치: leave-notice.js 가 함께 불러온다. 다른 화면에는 <script src="https://(CS 앱 주소)/chat-route.js" async></script>
 */
(function () {
  if (window.__yogiboChatRoute) return;
  window.__yogiboChatRoute = true;

  var script = document.currentScript;
  var base;
  try {
    base = new URL((script && script.src) || window.__yogiboChatRouteBase || "").origin;
  } catch {
    return;
  }

  var REFRESH_MS = 3 * 60 * 1000;
  var route = null; // { route: "kakao" } | { route: "talktalk", url }
  var loadedAt = 0;
  var loading = false;

  function load() {
    if (loading) return;
    loading = true;
    fetch(base + "/api/chat-route", { credentials: "omit" })
      .then(function (response) {
        return response.ok ? response.json() : null;
      })
      .then(function (data) {
        if (data && (data.route === "kakao" || (data.route === "talktalk" && /^https:\/\/talk\.naver\.com\//.test(data.url)))) {
          route = data;
          loadedAt = Date.now();
        }
      })
      .catch(function () {
        /* 못 읽으면 카카오 그대로 */
      })
      .then(function () {
        loading = false;
      });
  }

  function kakaoTarget(node) {
    for (var el = node; el && el !== document; el = el.parentNode) {
      if (el.nodeType !== 1) continue;
      var href = el.getAttribute("href") || "";
      var onclick = el.getAttribute("onclick") || "";
      if (href.indexOf("pf.kakao.com") !== -1 || onclick.indexOf("pf.kakao.com") !== -1) return el;
    }
    return null;
  }

  document.addEventListener(
    "click",
    function (event) {
      if (!route || route.route !== "talktalk") return;
      if (!kakaoTarget(event.target)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      window.open(route.url, "_blank", "noopener");
    },
    true,
  );

  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && Date.now() - loadedAt > REFRESH_MS) load();
  });

  load();
})();
