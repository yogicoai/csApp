"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";

// 회원 확인 점검 — 홈페이지 주소 끝에 ?botcheck=1 을 붙이면 chatbot.js 가 셀프가이드 대신 이 화면을 연다.
// 로그인 회원 → cafe24 회원 서명 → 서버 확인 순서로 어디서 막히는지 보여 준다. 회원 아이디·서명 값은 보여 주지 않는다.

type ParentState =
  | { kind: "waiting" }
  | { kind: "logout" }
  | { kind: "member"; memberId: string; token: string; tokenStatus: string; appKeyHint: string };
type KeyShape = { length: number; quoted: boolean; spaces: boolean; hidden: boolean; charset: string };
type ServerResult = { key: string; ok: boolean; detail: string; fields?: string[]; serverKey?: KeyShape; error?: string };
type StepState = "ok" | "fail" | "wait" | "skip";
type KeyComparison = { sameAsServer: boolean; givenSigns: boolean; givenVariant: string | null; signatureBytes: number; server: KeyShape; given: KeyShape };

// cafe24 문서 예시의 Service Key 는 44자(영문·숫자·+·/, 끝이 =)다.
const SAMPLE_SERVICE_KEY_LENGTH = 44;

const isKeyShape = (value: unknown): value is KeyShape =>
  Boolean(value) && typeof value === "object" && typeof (value as KeyShape).length === "number" && typeof (value as KeyShape).charset === "string";

const shapeText = (shape: KeyShape) =>
  `${shape.length}자 · ${shape.charset}${shape.quoted ? " · 따옴표 있음" : ""}${shape.spaces ? " · 공백 있음" : ""}${shape.hidden ? " · 보이지 않는 문자 있음" : ""}`;

function serverKeyHint(shape: KeyShape) {
  if (shape.quoted || shape.spaces || shape.hidden) return "값 앞뒤나 중간에 따옴표·공백·보이지 않는 문자가 섞여 있어요. 키만 다시 붙여 넣어 주세요.";
  if (shape.length !== SAMPLE_SERVICE_KEY_LENGTH) {
    return `cafe24 문서 예시의 Service Key 는 ${SAMPLE_SERVICE_KEY_LENGTH}자(끝이 =)예요. 다른 값(App Key·Client Secret 등)이 들어갔을 수 있어요.`;
  }
  return "";
}

function compareConclusion(result: KeyComparison, appKeyHint: string) {
  const app = appKeyHint ? `App Key 가 ${appKeyHint} 인 앱` : "App Key 가 chat.html 의 data-app-key 와 같은 앱";
  if (result.givenSigns && !result.sameAsServer) {
    return "붙여 넣은 키가 맞는 키예요. Vercel 의 CAFE24_SERVICE_KEY 를 이 키로 바꾸고 Redeploy 해 주세요.";
  }
  if (result.givenSigns) return "같은 키로 서명이 맞는데 서버 확인만 실패했어요. 이 화면을 캡처해서 개발 담당에게 보내 주세요.";
  if (result.sameAsServer) {
    return `서버 값과 같은 키지만 이 키로는 서명이 맞지 않아요. 개발자센터에서 ${app}의 Service Key 인지 확인해 주세요. 확실하다면 이 화면을 캡처해서 개발 담당에게 보내 주세요(서명 ${result.signatureBytes}바이트).`;
  }
  return `붙여 넣은 키로도 서명이 맞지 않아요. 개발자센터에서 ${app}을 열어 그 앱의 Service Key 를 복사했는지 확인해 주세요.`;
}

const SERVER_TEXT: Record<string, string> = {
  unconfigured: "서버에 CAFE24_SERVICE_KEY 가 없어요. Vercel 환경변수에 넣고 Redeploy 해 주세요.",
  signature:
    "서명이 서버의 Service Key 와 맞지 않아요. Vercel 의 CAFE24_SERVICE_KEY 가 chat.html 앱 키(data-app-key)와 같은 앱에서 발급한 Service Key 인지 확인해 주세요.",
  "no-member": "서명 안에서 회원 아이디 칸을 찾지 못했어요. 이 화면을 캡처해서 개발 담당에게 보내 주세요.",
  expired: "서명을 받은 지 1시간이 넘었어요. [다시 확인]을 눌러 주세요.",
  "no-iat": "서명에 받은 시각이 없거나 미래 시각이에요. 이 화면을 캡처해서 개발 담당에게 보내 주세요.",
  mismatch: "서명 속 회원과 로그인한 회원이 달라요. 로그아웃했다가 다시 로그인한 뒤 확인해 주세요.",
  alg: "서명 방식이 예상(HS512)과 달라요. 이 화면을 캡처해서 개발 담당에게 보내 주세요.",
  format: "서명 모양이 예상과 달라요. 이 화면을 캡처해서 개발 담당에게 보내 주세요.",
  payload: "서명 내용을 읽지 못했어요. 이 화면을 캡처해서 개발 담당에게 보내 주세요.",
};

function tokenStep(status: string): { state: StepState; text: string } | null {
  if (status === "ok") return { state: "ok", text: "cafe24 에서 회원 서명을 받았어요." };
  if (status === "empty") {
    return {
      state: "fail",
      text: "cafe24 가 빈 서명을 줬어요. cafe24 개발자센터에서 App Key 가 chat.html 의 data-app-key 와 같은 앱에 Service Key 가 발급돼 있는지, 그 앱이 쇼핑몰에 설치돼 있는지 확인해 주세요.",
    };
  }
  if (status === "no-app-key") return { state: "fail", text: "홈페이지에 넣은 챗봇 스크립트에 앱 키(data-app-key)가 없어요." };
  if (status === "no-sdk") return { state: "fail", text: "이 페이지에서 cafe24 SDK(CAFE24API)를 찾지 못했어요." };
  if (status === "timeout") return { state: "fail", text: "cafe24 가 10초 안에 답하지 않았어요. [다시 확인]을 눌러 주세요." };
  if (status.startsWith("error:")) return { state: "fail", text: `cafe24 오류: ${status.slice(6) || "알 수 없음"}` };
  return null;
}

function Step({ index, title, state, children }: { index: number; title: string; state: StepState; children: ReactNode }) {
  const mark = state === "ok" ? "✓" : state === "fail" ? "✕" : state === "wait" ? "…" : "–";
  return (
    <li className={`member-check-step is-${state}`}>
      <span className="member-check-mark" aria-hidden="true">
        {mark}
      </span>
      <div>
        <strong>
          {index}. {title}
        </strong>
        <div className="member-check-text">{children}</div>
      </div>
    </li>
  );
}

export function MemberCheck() {
  const [parent, setParent] = useState<ParentState>({ kind: "waiting" });
  const [waitedLong, setWaitedLong] = useState(false);
  const [round, setRound] = useState(0);
  const [server, setServer] = useState<ServerResult | null>(null);
  const [candidate, setCandidate] = useState("");
  const [compareBusy, setCompareBusy] = useState(false);
  const [comparison, setComparison] = useState<{ result?: KeyComparison; error?: string } | null>(null);

  // 부모(chatbot.js)에게 준비됐다고 알리고 cs:member / cs:logout 을 받는다.
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.source !== window.parent) return;
      const data = event.data;
      if (!data || typeof data !== "object") return;
      if (data.type === "cs:member" && typeof data.memberId === "string" && data.memberId.trim()) {
        setParent({
          kind: "member",
          memberId: data.memberId.trim().slice(0, 80),
          token: typeof data.memberToken === "string" ? data.memberToken.trim().slice(0, 4096) : "",
          tokenStatus: typeof data.tokenStatus === "string" ? data.tokenStatus.slice(0, 200) : "",
          appKeyHint: typeof data.appKeyHint === "string" ? data.appKeyHint.slice(0, 40) : "",
        });
      } else if (data.type === "cs:logout") {
        setParent({ kind: "logout" });
      }
    }
    window.addEventListener("message", onMessage);
    if (window.parent !== window) window.parent.postMessage({ type: "cs:ready" }, "*");
    const timer = window.setTimeout(() => setWaitedLong(true), 5000);
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(timer);
    };
  }, []);

  // 서명을 받으면 서버에서 확인한다(다시 확인을 누를 때마다 한 번 더).
  const token = parent.kind === "member" ? parent.token : "";
  const memberId = parent.kind === "member" ? parent.memberId : "";
  const checkKey = token ? `${token}#${round}` : "";
  const serverKey = server?.key;
  useEffect(() => {
    if (!checkKey || serverKey === checkKey) return;
    let alive = true;
    fetch("/api/cafe24/member-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberToken: token, memberId }),
    })
      .then(async (response): Promise<ServerResult> => {
        const json = (await response.json().catch(() => ({}))) as {
          ok?: unknown;
          detail?: unknown;
          fields?: unknown;
          serverKey?: unknown;
          error?: unknown;
        };
        if (!response.ok) {
          return { key: checkKey, ok: false, detail: "", error: typeof json.error === "string" ? json.error : `서버 응답 ${response.status}` };
        }
        return {
          key: checkKey,
          ok: json.ok === true,
          detail: typeof json.detail === "string" ? json.detail : "",
          fields: Array.isArray(json.fields) ? json.fields.map(String).slice(0, 20) : undefined,
          serverKey: isKeyShape(json.serverKey) ? json.serverKey : undefined,
        };
      })
      .catch((): ServerResult => ({ key: checkKey, ok: false, detail: "", error: "서버에 연결하지 못했어요." }))
      .then((result) => {
        if (alive) setServer(result);
      });
    return () => {
      alive = false;
    };
  }, [checkKey, serverKey, token, memberId]);

  function retry() {
    setRound((value) => value + 1);
    setComparison(null);
    if (window.parent !== window) window.parent.postMessage({ type: "cs:need-member-token" }, "*");
  }
  function login() {
    if (window.parent !== window) window.parent.postMessage({ type: "cs:request-login" }, "*");
  }
  // 키 비교 — 붙여 넣은 키는 이 요청에만 쓰고, 보낸 뒤 입력 칸을 비운다.
  async function compareKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = candidate;
    if (!key.trim() || !token || compareBusy) return;
    setCompareBusy(true);
    try {
      const response = await fetch("/api/cafe24/member-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberToken: token, memberId, candidateKey: key }),
      });
      const json = (await response.json().catch(() => ({}))) as { compare?: KeyComparison; error?: unknown };
      if (!response.ok || !json.compare) {
        setComparison({ error: typeof json.error === "string" ? json.error : `서버 응답 ${response.status}` });
      } else {
        setComparison({ result: json.compare });
      }
    } catch {
      setComparison({ error: "서버에 연결하지 못했어요." });
    } finally {
      setCompareBusy(false);
      setCandidate("");
    }
  }

  // 1. 로그인 회원
  let memberState: StepState = "wait";
  let memberText: ReactNode = "챗봇에서 회원 정보를 기다리는 중이에요…";
  if (parent.kind === "member") {
    memberState = "ok";
    memberText = "로그인한 회원이에요.";
  } else if (parent.kind === "logout") {
    memberState = "fail";
    memberText = "로그인하지 않았어요. 로그인한 뒤 다시 열어 주세요.";
  } else if (waitedLong) {
    memberState = "fail";
    memberText = "챗봇 스크립트와 연결되지 않았어요. yogibo.kr 주소 끝에 ?botcheck=1 을 붙여 열고 상담 아이콘을 눌러 주세요.";
  }

  // 2. cafe24 회원 서명
  const appKeyHint = parent.kind === "member" ? parent.appKeyHint : "";
  let tokenState: StepState = "skip";
  let tokenText: ReactNode = "로그인한 뒤에 확인해요.";
  if (parent.kind === "member") {
    const step = token ? { state: "ok" as const, text: "cafe24 에서 회원 서명을 받았어요." } : tokenStep(parent.tokenStatus);
    if (step) {
      tokenState = step.state;
      tokenText = (
        <>
          {step.text}
          {appKeyHint ? <span className="member-check-fields">챗봇 앱 키(App Key): {appKeyHint}</span> : null}
        </>
      );
    } else if (waitedLong) {
      tokenState = "fail";
      tokenText = "서명 결과가 오지 않았어요. 홈페이지를 새로고침한 뒤 다시 열어 주세요.";
    } else {
      tokenState = "wait";
      tokenText = "cafe24 에서 서명을 받는 중이에요…";
    }
  }

  // 3. 서버 확인
  let serverState: StepState = "skip";
  let serverText: ReactNode = "서명을 받은 뒤에 확인해요.";
  if (token) {
    if (!server || server.key !== checkKey) {
      serverState = "wait";
      serverText = "서버에서 서명을 확인하는 중이에요…";
    } else if (server.error) {
      serverState = "fail";
      serverText = server.error;
    } else if (server.ok) {
      serverState = "ok";
      serverText = "확인됐어요. 이제 '내 제품 맞춤 안내'와 '실시간 배송조회'가 이름·번호 없이 보여요.";
    } else {
      serverState = "fail";
      const keyHint = server.serverKey ? serverKeyHint(server.serverKey) : "";
      serverText = (
        <>
          {SERVER_TEXT[server.detail] ?? `확인하지 못했어요(${server.detail || "알 수 없음"}).`}
          {server.fields?.length ? <span className="member-check-fields">서명 안 칸: {server.fields.join(", ")}</span> : null}
          {server.serverKey ? (
            <span className="member-check-fields">
              서버(Vercel)에 들어 있는 값: {shapeText(server.serverKey)}
              {keyHint ? ` — ${keyHint}` : ""}
            </span>
          ) : null}
        </>
      );
    }
  }

  return (
    <main className="member-check">
      <h1>회원 확인 점검</h1>
      <p className="member-check-lead">
        자사몰 로그인 회원이 이름·번호 없이 &apos;내 제품 맞춤 안내&apos;를 볼 수 있는지 단계별로 확인해요. 주소 끝에 ?botcheck=1 을 붙였을
        때만 열리는 화면이라 고객에게는 보이지 않아요.
      </p>
      <ol className="member-check-steps" aria-live="polite">
        <Step index={1} title="로그인 회원" state={memberState}>
          {memberText}
        </Step>
        <Step index={2} title="cafe24 회원 서명" state={tokenState}>
          {tokenText}
        </Step>
        <Step index={3} title="서버 확인" state={serverState}>
          {serverText}
        </Step>
      </ol>
      {token && server?.key === checkKey && server.detail === "signature" ? (
        <section className="member-check-compare" aria-label="키 비교">
          <strong>키 비교</strong>
          <p>
            cafe24 개발자센터 → {appKeyHint ? `App Key 가 ${appKeyHint} 인 앱` : "챗봇 앱 키와 같은 앱"} → 개발 정보 → 인증 정보의{" "}
            <b>Service Key</b>를 [보기]로 열어 복사해 붙여 넣고 [비교]를 눌러 주세요. 서버(Vercel) 값과 같은지, 이 키로 서명이 맞는지 알려
            드려요. 붙여 넣은 키는 저장하지 않아요.
          </p>
          <form onSubmit={compareKey}>
            <input
              type="password"
              value={candidate}
              onChange={(event) => setCandidate(event.target.value)}
              placeholder="Service Key 붙여 넣기"
              autoComplete="off"
              spellCheck={false}
              aria-label="Service Key"
            />
            <button type="submit" disabled={!candidate.trim() || compareBusy}>
              {compareBusy ? "비교 중…" : "비교"}
            </button>
          </form>
          {comparison?.error ? <p className="member-check-compare-error">{comparison.error}</p> : null}
          {comparison?.result ? (
            <div className="member-check-compare-result">
              <ul>
                <li>이 키로 서명이: {comparison.result.givenSigns ? "맞아요 ✓" : "안 맞아요 ✕"}</li>
                <li>서버(Vercel) 값과: {comparison.result.sameAsServer ? "같아요" : "달라요"}</li>
                <li>서버 값: {shapeText(comparison.result.server)}</li>
                <li>붙여 넣은 값: {shapeText(comparison.result.given)}</li>
              </ul>
              <p>{compareConclusion(comparison.result, appKeyHint)}</p>
            </div>
          ) : null}
        </section>
      ) : null}
      <div className="member-check-actions">
        {parent.kind === "logout" ? (
          <button type="button" onClick={login}>
            로그인하기
          </button>
        ) : null}
        <button type="button" className={parent.kind === "logout" ? "is-plain" : undefined} onClick={retry}>
          다시 확인
        </button>
      </div>
    </main>
  );
}
