/*
 * 자사몰 챗봇(셀프가이드) 팝업 — 요기보 홈페이지(cafe24)에 한 줄로 심는다.
 *   <script src="https://<셀프가이드 서버>/chatbot.js" data-app-key="<cafe24 앱 키>" defer></script>
 *
 * 퀵메뉴의 상담 아이콘(#chat-open-btn — data-button 으로 바꿀 수 있음)을 누르면 셀프가이드를 띄운다.
 *  · PC(801px 이상): 오른쪽 아래 400×750 팝업 · 휴대폰(800px 이하): 전체 화면(아래에서 위로) + 뒤 화면 스크롤 잠금
 *  · 어느 앱을 열지: 평소에는 DEFAULT_APP(지금은 새 앱). 홈페이지 주소 끝에 ?newbot=1 → 새 앱, ?newbot=0 → 예전 앱
 *    (그 탭에서는 다른 페이지로 옮겨도 기억). 예전 앱으로 되돌릴 때는 DEFAULT_APP 만 "old" 로 바꿔 배포한다 — cafe24 는 다시 안 고친다.
 *  · 회원 ID: cafe24 SDK(CAFE24API)로 읽어 처음 열 때 주소(?mid=)로, 늦게 확인되면 postMessage(cs:member)로 넘긴다.
 *  · 새 앱에는 그 회원이 맞다는 cafe24 서명(getEncryptedMemberId)도 cs:member 에 실어 보낸다 — 서버가 앱 Service Key 로
 *    확인하면 '내 제품 맞춤 안내'·'실시간 배송조회'를 이름·번호 입력 없이 보여 준다. 20분이 지났거나 셀프가이드가
 *    달라고 하면(cs:need-member-token) 새로 받는다. 서명을 못 받으면 예전처럼 이름·번호로 확인한다.
 *  · 점검: 홈페이지 주소 끝에 ?botcheck=1 → 셀프가이드 대신 '회원 확인 점검' 화면(/guide/member-check)을 연다.
 *    로그인 회원 → cafe24 서명 → 서버 확인 단계별 결과가 보인다(그 페이지에서만, 기억하지 않음).
 *  · 셀프가이드가 로그인을 요청하면(cs:request-login) 로그인 화면으로 보내고, 로그인 뒤 이 페이지로 돌아온다.
 *  · 예전 코드(팝업 #csg-container + 인라인 스크립트)가 남아 있어도 상담 아이콘 클릭을 이 스크립트가 먼저 받아 팝업이 하나만 열린다.
 */
(function () {
  var script = document.currentScript;
  if (!script || window.__yogiboChatbot) return;
  window.__yogiboChatbot = true;

  var DEFAULT_APP = "new"; // "old": 예전 앱 · "new": 이 스크립트를 준 앱
  var OLD_ORIGIN = "https://cs-fawn-alpha.vercel.app";
  var NEW_ORIGIN;
  try {
    NEW_ORIGIN = new URL(script.src).origin;
  } catch {
    return;
  }
  var appKey = script.getAttribute("data-app-key") || "";
  var loginBase = script.getAttribute("data-login") || "/member/login.html";
  var channel = (script.getAttribute("data-channel") || "ownmall").replace(/[^a-z0-9-]/gi, "") || "ownmall";
  var buttonSelector = script.getAttribute("data-button") || "#chat-open-btn";
  var MOBILE_MAX = 800;

  // 어느 앱을 열지 — ?newbot=1/0 은 이 탭(sessionStorage)에 기억한다.
  function pickApp() {
    var flag = null;
    try {
      flag = new URLSearchParams(window.location.search).get("newbot");
    } catch {}
    try {
      if (flag === "1" || flag === "0") window.sessionStorage.setItem("yogiboNewBot", flag);
      else flag = window.sessionStorage.getItem("yogiboNewBot");
    } catch {}
    if (flag === "1") return "new";
    if (flag === "0") return "old";
    return DEFAULT_APP;
  }
  // ?botcheck=1 — 회원 확인 점검 화면(새 앱 서버). 이 페이지에서만 쓰고 기억하지 않는다.
  var check = false;
  try {
    check = new URLSearchParams(window.location.search).get("botcheck") === "1";
  } catch {}
  var app = check ? "new" : pickApp();
  var origin = app === "new" ? NEW_ORIGIN : OLD_ORIGIN;
  var src = origin + (check ? "/guide/member-check" : "/guide/" + channel);
  if (check) console.info("[chatbot] 회원 확인 점검 화면으로 열어요(botcheck).");
  else if (app !== DEFAULT_APP) console.info("[chatbot] " + (app === "new" ? "새" : "예전") + " 챗봇으로 열어요(newbot).");

  var CSS =
    ".ycb-box{position:fixed;background:#f4f7fa;overflow:hidden;opacity:0;visibility:hidden;transition:all .3s cubic-bezier(.25,.8,.25,1);font-family:'Pretendard',sans-serif;}" +
    "@media screen and (min-width:801px){.ycb-box{bottom:30px;right:90px;z-index:9999;width:400px;height:750px;max-height:85vh;border-radius:28px;" +
    "box-shadow:0 30px 60px rgba(30,120,145,.18),0 6px 20px rgba(88,181,202,.1);transform:translateX(20px) scale(.95);transform-origin:bottom right;}" +
    ".ycb-box.ycb-show{opacity:1;visibility:visible;transform:translateX(0) scale(1);}}" +
    "@media screen and (max-width:800px){.ycb-box{top:0;left:0;right:0;bottom:0;z-index:999999999;width:100%;height:100%;height:100dvh;margin:0;border:0;border-radius:0;transform:translateY(100%);}" +
    ".ycb-box.ycb-show{opacity:1;visibility:visible;transform:translateY(0);}}" +
    ".ycb-frame{width:101%;height:100%;border:0;display:block;background:#f4f7fa;}" +
    ".ycb-loading{position:absolute;top:0;right:0;bottom:0;left:0;z-index:5;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#f4f7fa;transition:opacity .3s ease;}" +
    ".ycb-box.ycb-loaded .ycb-loading{opacity:0;visibility:hidden;pointer-events:none;}" +
    ".ycb-spinner{width:38px;height:38px;margin-bottom:14px;border:3px solid #d5e3e8;border-top-color:#5cb4cc;border-radius:50%;animation:ycb-spin .8s linear infinite;}" +
    ".ycb-loading p{margin:0;font-size:13px;color:#7c8086;}" +
    "@keyframes ycb-spin{to{transform:rotate(360deg);}}" +
    ".ycb-close{position:absolute;top:12px;right:12px;z-index:10;width:34px;height:34px;padding:0;border:0;border-radius:50%;background:rgba(255,255,255,.9);color:#33363f;" +
    "cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,.15);}" +
    ".ycb-close:hover{background:#fff;}" +
    ".ycb-close svg{width:16px;height:16px;display:block;}";

  var box = null;
  var frame = null;
  var memberId = "";
  var memberToken = "";
  var tokenAt = 0;
  var tokenBusy = false;
  var tokenStatus = ""; // 서명 받기 결과(점검 화면용): ok · empty · no-app-key · no-sdk · timeout · error:…
  var sdkInstance = null;
  var TOKEN_REFRESH_MS = 20 * 60 * 1000;
  var childReady = false;
  var locked = false;
  var savedScroll = 0;

  function build() {
    if (box) return;
    var style = document.createElement("style");
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
    box = document.createElement("div");
    box.className = "ycb-box";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", "고객센터 셀프 가이드");
    var closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "ycb-close";
    closeButton.setAttribute("aria-label", "닫기");
    closeButton.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    closeButton.addEventListener("click", closeBox);
    var loading = document.createElement("div");
    loading.className = "ycb-loading";
    loading.innerHTML = '<div class="ycb-spinner"></div><p>불러오는 중…</p>';
    frame = document.createElement("iframe");
    frame.className = "ycb-frame";
    frame.title = "Yogibo 고객센터 셀프 가이드";
    frame.setAttribute("allow", "clipboard-write");
    frame.addEventListener("load", function () {
      if (frame.getAttribute("src")) box.classList.add("ycb-loaded");
    });
    box.appendChild(closeButton);
    box.appendChild(loading);
    box.appendChild(frame);
    document.body.appendChild(box);
  }

  function isOpen() {
    return Boolean(box && box.classList.contains("ycb-show"));
  }

  // 휴대폰에서 팝업이 떠 있는 동안 뒤 화면이 움직이지 않게 — 닫으면 보던 자리로 돌아간다.
  function lockScroll() {
    if (locked || window.innerWidth > MOBILE_MAX) return;
    locked = true;
    savedScroll = window.pageYOffset;
    var body = document.body.style;
    body.overflow = "hidden";
    body.position = "fixed";
    body.top = "-" + savedScroll + "px";
    body.width = "100%";
  }
  function unlockScroll() {
    if (!locked) return;
    locked = false;
    var body = document.body.style;
    body.removeProperty("overflow");
    body.removeProperty("position");
    body.removeProperty("top");
    body.removeProperty("width");
    window.scrollTo(0, savedScroll);
  }

  function openBox() {
    build();
    // 처음 열 때만 불러온다. 회원 ID 를 이미 알면 주소(mid)로 함께 넘긴다.
    if (!frame.getAttribute("src")) frame.setAttribute("src", src + (memberId ? "?mid=" + encodeURIComponent(memberId) : ""));
    void box.offsetWidth; // 처음 붙인 뒤에도 열리는 움직임이 보이게
    box.classList.add("ycb-show");
    lockScroll();
    fetchMemberToken(false);
    pushMember();
  }
  function closeBox() {
    if (!box) return;
    box.classList.remove("ycb-show");
    unlockScroll();
  }

  // 상담 아이콘 — 예전 인라인 스크립트의 클릭 처리보다 먼저(캡처 단계) 받아서 팝업이 하나만 열리게 한다.
  function isChatButton(target) {
    try {
      return Boolean(target && target.closest && target.closest(buttonSelector));
    } catch {
      return false; // data-button 에 잘못된 선택자를 넣은 경우
    }
  }
  document.addEventListener(
    "click",
    function (event) {
      if (!isChatButton(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
      if (isOpen()) closeBox();
      else openBox();
    },
    true
  );
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && isOpen()) closeBox();
  });
  // 예전 코드나 다른 곳에서 부르는 이름도 이 팝업으로
  window.csgOpen = openBox;
  window.csgClose = closeBox;
  window.yogiboChatbot = { app: app, open: openBox, close: closeBox };

  // ── 회원 ID(cafe24 SDK) ────────────────────────────────────────────────
  function pushMember() {
    if (!childReady || !frame || !frame.contentWindow) return;
    var message = { type: memberId ? "cs:member" : "cs:logout", memberId: memberId };
    if (memberId && memberToken && app === "new") message.memberToken = memberToken;
    if (memberId && tokenStatus && app === "new") message.tokenStatus = tokenStatus;
    // 점검 화면에서만 — 개발자센터에서 같은 앱을 찾을 수 있게 앱 키 앞 4자·끝 2자만
    if (check && appKey) message.appKeyHint = appKey.slice(0, 4) + "…" + appKey.slice(-2) + " (" + appKey.length + "자)";
    frame.contentWindow.postMessage(message, origin);
  }
  function setMember(id) {
    id = typeof id === "string" ? id.trim() : "";
    if (!id || id === memberId) return;
    memberId = id;
    memberToken = "";
    if (frame) fetchMemberToken(true); // 팝업을 연 적이 있을 때만 — 처음 열 때는 openBox 가 받는다
    pushMember();
  }
  // 그 회원이 맞다는 cafe24 서명 — 새 앱에만, Service Key 가 발급된 앱에서만 받아진다.
  function setTokenStatus(value) {
    tokenStatus = value;
    pushMember();
  }
  function fetchMemberToken(force) {
    if (app !== "new" || !memberId || tokenBusy) return;
    if (!appKey) return setTokenStatus("no-app-key");
    if (!force && memberToken && Date.now() - tokenAt < TOKEN_REFRESH_MS) return;
    var api = sdkInstance && typeof sdkInstance.getEncryptedMemberId === "function" ? sdkInstance : window.CAFE24API;
    if (!api || typeof api.getEncryptedMemberId !== "function") return setTokenStatus("no-sdk");
    var forMember = memberId;
    tokenBusy = true;
    var guard = window.setTimeout(function () {
      tokenBusy = false;
      setTokenStatus("timeout");
    }, 10000);
    try {
      api.getEncryptedMemberId(appKey, function (error, response) {
        window.clearTimeout(guard);
        tokenBusy = false;
        var value = response && (response.member_id || (response.id && response.id.member_id));
        if (forMember !== memberId) return fetchMemberToken(true); // 그 사이 회원이 바뀌었으면 다시
        if (error) {
          var detail = response && response.error ? response.error.code + " " + response.error.message : error.message;
          return setTokenStatus("error:" + String(detail || "").slice(0, 160));
        }
        if (typeof value !== "string" || value.split(".").length !== 3) return setTokenStatus("empty");
        memberToken = value;
        tokenAt = Date.now();
        setTokenStatus("ok");
      });
    } catch (thrown) {
      window.clearTimeout(guard);
      tokenBusy = false;
      setTokenStatus("error:" + String((thrown && thrown.message) || thrown).slice(0, 160));
    }
  }
  function fetchMemberOnce() {
    var api = window.CAFE24API;
    if (!api) return;
    try {
      if (typeof api.getCustomerInfo === "function") {
        api.getCustomerInfo(function (error, response) {
          if (response && response.customer && response.customer.member_id) setMember(response.customer.member_id);
        });
      }
      if (typeof api.getMemberID === "function") {
        api.getMemberID(function (response) {
          setMember(response);
        });
      }
    } catch {}
  }
  function initCafe24(attempt) {
    if (typeof window.CAFE24API === "undefined") {
      if (attempt < 20) window.setTimeout(function () { initCafe24(attempt + 1); }, 300);
      return;
    }
    if (appKey) {
      try {
        var instance = window.CAFE24API.init(appKey);
        if (instance && typeof instance === "object") sdkInstance = instance;
      } catch {} // 예전 코드가 이미 init 했을 수 있다
    }
    fetchMemberOnce();
    // SNS 로그인은 늦게 확인될 수 있어 1초마다 6번까지 다시 본다.
    var tries = 0;
    var timer = window.setInterval(function () {
      tries += 1;
      fetchMemberOnce();
      if (memberId || tries >= 6) window.clearInterval(timer);
    }, 1000);
  }
  initCafe24(0);

  // ── 셀프가이드가 보내는 신호 — 우리 iframe 에서 온 것만 받는다 ─────────────
  window.addEventListener("message", function (event) {
    if (!frame || event.source !== frame.contentWindow || event.origin !== origin) return;
    var data = event.data;
    if (!data || typeof data !== "object") return;
    if (data.type === "cs:ready") {
      childReady = true;
      pushMember();
    } else if (data.type === "cs:need-member-token") {
      fetchMemberToken(true);
    } else if (data.type === "cs:request-login") {
      var here = window.location.pathname + window.location.search;
      window.location.href = loginBase + (loginBase.indexOf("?") === -1 ? "?" : "&") + "returnUrl=" + encodeURIComponent(here);
    }
    // cs:height 는 팝업 크기가 정해져 있어 쓰지 않는다.
  });

  function checkButton() {
    var found = null;
    try {
      found = document.querySelector(buttonSelector);
    } catch {}
    if (!found) console.warn("[chatbot] 상담 버튼(" + buttonSelector + ")을 찾지 못했어요.");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", checkButton);
  else checkButton();
})();
