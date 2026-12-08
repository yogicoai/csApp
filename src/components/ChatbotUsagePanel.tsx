"use client";

import { MousePointerClick, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

// 대시보드 '자사몰 챗봇 열림' — 자사몰 화면의 챗봇 버튼으로 셀프가이드를 연 횟수를 날짜별로 보여 준다(lib/chatbotUsage).

type UsageDay = { date: string; opens: number; people: number };

type Usage = {
  days: number;
  since: string;
  until: string;
  totalOpens: number;
  totalPeople: number;
  averagePerDay: number;
  today: UsageDay;
  busiest: UsageDay | null;
  daily: UsageDay[];
};

const RANGES = [7, 30, 90];
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function weekdayOf(date: string) {
  return WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()];
}

function shortDate(date: string) {
  const [, month, day] = date.split("-");
  return `${Number(month)}/${Number(day)}`;
}

function formatAverage(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function ChatbotUsagePanel() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Usage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/analytics/chatbot?days=${days}`, { cache: "no-store" });
      if (!response.ok) throw new Error("failed");
      setData((await response.json()) as Usage);
    } catch {
      setError("자사몰 챗봇 기록을 불러오지 못했어요.");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    // 첫 로드는 다음 틱으로 미뤄 렌더 중 상태 변경을 피한다(EngagementDashboard 와 같다).
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const daily = data?.daily ?? [];
  const max = Math.max(1, ...daily.map((day) => day.opens));
  const lastIndex = daily.length - 1;

  return (
    <div className="dashboard-panel usage-panel">
      <div className="usage-head">
        <h3>
          <MousePointerClick size={16} /> 자사몰 챗봇 열림 <small>자사몰 화면의 챗봇 버튼으로 연 횟수</small>
        </h3>
        <div className="usage-controls">
          <div className="period-toggle" role="tablist" aria-label="자사몰 챗봇 기간">
            {RANGES.map((range) => (
              <button
                key={range}
                className={range === days ? "active" : ""}
                onClick={() => setDays(range)}
                type="button"
                role="tab"
                aria-selected={range === days}
              >
                {range}일
              </button>
            ))}
          </div>
          <button className="icon-button" onClick={() => void load()} type="button" aria-label="자사몰 챗봇 새로고침">
            <RefreshCw size={16} className={loading ? "spin-icon" : ""} />
          </button>
        </div>
      </div>

      {error ? (
        <p className="empty-state">{error}</p>
      ) : !data ? (
        <p className="empty-state">불러오는 중…</p>
      ) : (
        <>
          <dl className="usage-stats">
            <div>
              <dt>오늘</dt>
              <dd>
                {data.today.opens}회 <small>{data.today.people}명</small>
              </dd>
            </div>
            <div>
              <dt>하루 평균</dt>
              <dd>{formatAverage(data.averagePerDay)}회</dd>
            </div>
            <div>
              <dt>최근 {data.days}일</dt>
              <dd>
                {data.totalOpens}회 <small>{data.totalPeople}명</small>
              </dd>
            </div>
            <div>
              <dt>가장 많은 날</dt>
              <dd>
                {data.busiest ? (
                  <>
                    {data.busiest.opens}회{" "}
                    <small>
                      {shortDate(data.busiest.date)}({weekdayOf(data.busiest.date)})
                    </small>
                  </>
                ) : (
                  "—"
                )}
              </dd>
            </div>
          </dl>

          <div
            className={`usage-chart usage-chart--${data.days}`}
            role="img"
            aria-label={`최근 ${data.days}일 자사몰 챗봇 열림: 모두 ${data.totalOpens}회, 하루 평균 ${formatAverage(data.averagePerDay)}회`}
          >
            {daily.map((day, index) => {
              const isToday = index === lastIndex;
              const weekday = weekdayOf(day.date);
              // 7일은 날마다, 30·90일은 월요일과 오늘만 날짜를 쓴다(오늘 바로 앞 월요일은 겹쳐서 뺀다).
              const showDate = data.days === 7 || isToday || (weekday === "월" && index < lastIndex - 2);
              return (
                <div
                  className={`usage-col${isToday ? " is-today" : ""}`}
                  key={day.date}
                  title={`${shortDate(day.date)}(${weekday}) · ${day.opens}회 · ${day.people}명`}
                >
                  <div className="usage-track">
                    <span className="usage-count">{data.days <= 30 && day.opens > 0 ? day.opens : ""}</span>
                    <span className="usage-bar" style={{ height: `calc((100% - 16px) * ${day.opens / max})` }} />
                  </div>
                  <span className={`usage-date${weekday === "토" || weekday === "일" ? " is-weekend" : ""}`}>
                    {showDate && <span>{isToday ? "오늘" : shortDate(day.date)}</span>}
                  </span>
                </div>
              );
            })}
          </div>

          <p className="usage-note">
            같은 화면에서 닫았다 다시 연 건 1번으로, 회사 IP는 빼고 세요. 사람 수는 브라우저 창 기준이에요. 경로를 함께 남기기 전 기록에는 문자·카톡 메뉴 링크로 들어온 방문이 섞여 있을 수 있어요.
          </p>

          <details className="usage-table">
            <summary>날짜별 표</summary>
            <table>
              <thead>
                <tr>
                  <th>날짜</th>
                  <th>열림</th>
                  <th>사람</th>
                </tr>
              </thead>
              <tbody>
                {[...daily].reverse().map((day) => (
                  <tr key={day.date}>
                    <td>
                      {shortDate(day.date)}({weekdayOf(day.date)})
                    </td>
                    <td>{day.opens}</td>
                    <td>{day.people}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </div>
  );
}
