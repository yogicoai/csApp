"use client";

import { ExternalLink, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  CHAT_ROUTE_MODES,
  type ChatRouteMode,
  DEFAULT_SWITCH_AT,
  KAKAO_USAGE_CHANGED_EVENT,
  kstDateTimeLabel,
  SWITCH_AT_MAX,
  type UsageLevel,
} from "@/lib/kakaoRoute";
import type { KakaoRouteState } from "@/lib/kakaoUsage";

// 카카오 상담톡(톡브릿지) 사용량 + 홈페이지 카톡 버튼 연결(카카오 / 네이버 톡톡) 설정.

const LEVEL_TEXT: Record<UsageLevel, string> = {
  unknown: "사용량 모름",
  ok: "여유 있음",
  warn: "80% 넘게 씀",
  switch: "거의 다 씀",
  empty: "다 씀",
};

const REASON_TEXT: Record<string, string> = {
  manual: "직접 고른 연결",
  low: "남은 건수가 전환 기준 이하",
  ok: "남은 건수 여유",
  unknown: "사용량을 몰라 카카오 그대로",
};

export function KakaoUsagePanel() {
  const [state, setState] = useState<KakaoRouteState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [mode, setMode] = useState<ChatRouteMode>("auto");
  const [switchAt, setSwitchAt] = useState(String(DEFAULT_SWITCH_AT));
  const [talktalkUrl, setTalktalkUrl] = useState("");
  const [saving, setSaving] = useState(false);

  const apply = useCallback((next: KakaoRouteState) => {
    setState(next);
    setMode(next.settings.mode);
    setSwitchAt(String(next.settings.switchAt));
    setTalktalkUrl(next.settings.talktalkUrl);
    window.dispatchEvent(new Event(KAKAO_USAGE_CHANGED_EVENT));
  }, []);

  const load = useCallback(
    async (fresh = false) => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/admin/kakao-usage${fresh ? "?fresh=1" : ""}`, { cache: "no-store" });
        const body = await response.json().catch(() => null);
        if (!response.ok || !body) throw new Error(body?.error ?? "사용량을 불러오지 못했어요.");
        apply(body as KakaoRouteState);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "사용량을 불러오지 못했어요.");
      } finally {
        setLoading(false);
      }
    },
    [apply],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function save() {
    setSaving(true);
    setError("");
    setSaved("");
    try {
      const response = await fetch("/api/admin/kakao-usage", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, switchAt: Number(switchAt), talktalkUrl: talktalkUrl.trim() }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body) throw new Error(body?.error ?? "저장하지 못했어요.");
      apply(body as KakaoRouteState);
      setSaved("저장했어요. 홈페이지 카톡 버튼에는 1~3분 안에 반영돼요.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "저장하지 못했어요.");
    } finally {
      setSaving(false);
    }
  }

  const usage = state?.usage ?? null;
  const percent = usage && usage.included > 0 ? Math.min(100, Math.round((usage.used / usage.included) * 100)) : 0;
  const dirty =
    state &&
    (mode !== state.settings.mode ||
      Number(switchAt) !== state.settings.switchAt ||
      talktalkUrl.trim() !== state.settings.talktalkUrl);

  return (
    <div className="ku-wrap">
      <section className="ku-panel" aria-labelledby="ku-usage-title">
        <div className="ku-head">
          <div>
            <h2 id="ku-usage-title">이번 결제 주기 사용량</h2>
            <p>톡브릿지 센터 ‘사용량’ 화면과 같은 숫자예요. 같은 고객이 같은 날 여러 번 와도 1건(한국 시간 기준 하루)이에요.</p>
          </div>
          <button type="button" className="ln-ghost" onClick={() => void load(true)} disabled={loading}>
            <RefreshCw size={14} className={loading ? "ku-spin" : undefined} /> 다시 읽기
          </button>
        </div>

        {state && !state.configured ? (
          <div className="ku-setup">
            <strong>톡브릿지 관리 전용 키가 아직 없어요</strong>
            <ol>
              <li>톡브릿지 센터 → 연동 관리 → 개발자 → Agent Key 에서 권한을 ‘관리 전용’으로 골라 새 키를 만들어요.</li>
              <li>Vercel 프로젝트 환경 변수에 <code>KAKAO_TALKBRIDGE_MANAGE_KEY</code> 로 넣고 Redeploy 해요.</li>
              <li>이 화면에서 [다시 읽기]를 눌러 숫자가 센터와 같은지 봐요.</li>
            </ol>
            <p>키는 이 앱 서버에만 두고, 사용량을 읽는 데만 써요. 키가 없는 동안 홈페이지 카톡 버튼은 카카오 그대로예요.</p>
          </div>
        ) : null}

        {state?.configured && state.usageError ? <p className="ku-error">{state.usageError}</p> : null}
        {error ? <p className="ku-error">{error}</p> : null}

        {usage ? (
          <div className={`ku-meter is-${state?.level ?? "unknown"}`}>
            <div className="ku-numbers">
              <span className="ku-big">
                {usage.used}
                <small> / {usage.included}건</small>
              </span>
              <span className="ku-level">{LEVEL_TEXT[state?.level ?? "unknown"]}</span>
            </div>
            <div
              className="ku-bar"
              role="meter"
              aria-label="이번 결제 주기 사용량"
              aria-valuemin={0}
              aria-valuemax={usage.included}
              aria-valuenow={usage.used}
            >
              <span style={{ width: `${percent}%` }} />
            </div>
            <dl className="ku-facts">
              <div>
                <dt>남은 건수</dt>
                <dd>{usage.remaining}건</dd>
              </div>
              <div>
                <dt>요금제</dt>
                <dd>{usage.plan || "-"}</dd>
              </div>
              <div>
                <dt>다시 충전(다음 결제)</dt>
                <dd>{usage.cycleEnd ? kstDateTimeLabel(usage.cycleEnd) : "-"}</dd>
              </div>
              <div>
                <dt>읽은 때</dt>
                <dd>{kstDateTimeLabel(usage.fetchedAt)}</dd>
              </div>
            </dl>
          </div>
        ) : state?.configured && !state.usageError ? (
          <p className="ku-muted">아직 읽은 사용량이 없어요. [다시 읽기]를 눌러 주세요.</p>
        ) : null}
      </section>

      <section className="ku-panel" aria-labelledby="ku-route-title">
        <div className="ku-head">
          <div>
            <h2 id="ku-route-title">홈페이지 카톡 버튼 연결</h2>
            <p>
              남은 건수가 전환 기준 이하가 되면 홈페이지(yogibo.kr) 카톡 버튼을 네이버 톡톡 상담으로 돌리고, 다음 결제로 다시
              충전되면 카카오로 돌아와요.
            </p>
          </div>
        </div>

        {state ? (
          <p className={state.route === "talktalk" ? "ku-route is-talk" : "ku-route"}>
            지금: 카톡 버튼 → <strong>{state.route === "talktalk" ? "네이버 톡톡" : "카카오 상담톡"}</strong>
            <span>
              {REASON_TEXT[state.reason] ?? ""}
              {state.routeChangedAt ? ` · ${kstDateTimeLabel(state.routeChangedAt)}부터` : ""}
            </span>
          </p>
        ) : null}

        <div className="ku-form">
          <fieldset className="ku-modes">
            <legend>연결 방식</legend>
            {CHAT_ROUTE_MODES.map((item) => (
              <label key={item.key} className={mode === item.key ? "is-on" : undefined}>
                <input
                  type="radio"
                  name="ku-mode"
                  value={item.key}
                  checked={mode === item.key}
                  onChange={() => setMode(item.key)}
                />
                {item.label}
              </label>
            ))}
          </fieldset>

          <label className="ku-field">
            <span>전환 기준 — 남은 건수가 이 수 이하이면 톡톡으로</span>
            <input
              type="number"
              min={0}
              max={SWITCH_AT_MAX}
              value={switchAt}
              onChange={(event) => setSwitchAt(event.target.value)}
              disabled={mode !== "auto"}
            />
          </label>

          <label className="ku-field">
            <span>네이버 톡톡 상담 주소</span>
            <div className="ku-url">
              <input
                type="url"
                value={talktalkUrl}
                onChange={(event) => setTalktalkUrl(event.target.value)}
                placeholder="https://talk.naver.com/..."
                spellCheck={false}
              />
              <a className="ln-ghost" href={talktalkUrl} target="_blank" rel="noreferrer">
                <ExternalLink size={14} /> 열어 보기
              </a>
            </div>
            <small>[열어 보기]로 고객이 쓰는 ‘요기보 Yogibo’ 톡톡 상담 창이 열리는지 꼭 확인해 주세요.</small>
          </label>

          <div className="ku-actions">
            <button type="button" className="sc-primary" onClick={() => void save()} disabled={saving || !dirty}>
              {saving ? "저장 중…" : "저장"}
            </button>
            {saved ? <span className="ku-saved">{saved}</span> : null}
          </div>
        </div>

        <ul className="ku-notes">
          <li>카카오 채널을 카카오톡에서 직접 찾아 들어온 고객은 돌릴 수 없어요. 건수를 다 쓰면 톡브릿지가 새 상담을 받지 않아요.</li>
          <li>이미 열려 있는 오늘 상담은 그대로 이어져요(같은 고객 같은 날은 건수가 늘지 않아요).</li>
          <li>톡브릿지도 80%를 쓰거나 다 쓰면 가입한 대표 이메일로 알려 줘요.</li>
        </ul>
      </section>

      {state && state.events.length > 0 ? (
        <section className="ku-panel" aria-labelledby="ku-events-title">
          <h2 id="ku-events-title">연결이 바뀐 기록</h2>
          <ul className="ku-events">
            {state.events.map((event) => (
              <li key={event.at}>
                <span>{kstDateTimeLabel(event.at)}</span>
                <strong>{event.route === "talktalk" ? "→ 네이버 톡톡" : "→ 카카오 상담톡"}</strong>
                <span>
                  {REASON_TEXT[event.reason] ?? ""}
                  {event.used !== null && event.included !== null ? ` · ${event.used}/${event.included}건` : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
