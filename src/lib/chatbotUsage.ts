import { connectDB } from "@/lib/db";
import { EventLog } from "@/models/EventLog";

// 자사몰 챗봇 이용 — 자사몰 화면의 챗봇(AI 상담) 버튼으로 셀프가이드를 연 횟수를 날짜별로 센다.
//
// 자사몰 퀵메뉴는 버튼을 처음 누를 때 셀프가이드 iframe 을 불러오고(docs/cafe24-embed-popup.html),
// 셀프가이드는 열릴 때 'visit' 이벤트를 남긴다. 그래서 같은 화면에서 닫았다 다시 연 것은 1번으로 센다.
// 방문의 metadata.via 가 'cafe24'(자사몰 안에서 열림)인 것만 세고, via 를 남기기 전 기록은 자사몰 채널 방문 전체를 센다.
// 회사 IP(BLOCKED_IPS) 방문은 애초에 기록되지 않는다(api/events).

export type ChatbotUsageDay = { date: string; opens: number; people: number };

export type ChatbotUsage = {
  days: number;
  since: string;
  until: string;
  totalOpens: number;
  totalPeople: number;
  averagePerDay: number;
  today: ChatbotUsageDay;
  busiest: ChatbotUsageDay | null;
  daily: ChatbotUsageDay[];
};

export const CHATBOT_USAGE_RANGES = [7, 30, 90] as const;

const TIMEZONE = "Asia/Seoul";
const DAY_MS = 86_400_000;
const KST_OFFSET_MS = 9 * 3_600_000;

export function normalizeUsageDays(value: string | null): number {
  const days = Number(value);
  return (CHATBOT_USAGE_RANGES as readonly number[]).includes(days) ? days : 30;
}

// 한국 날짜(YYYY-MM-DD)
function kstDate(date: Date) {
  return new Date(date.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

// 사람 수는 셀프가이드의 익명 세션(탭 단위) 수로 센다. 세션 ID 가 없는 방문은 한 번을 한 사람으로 본다.
const PERSON = {
  $cond: [{ $gt: [{ $strLenCP: { $ifNull: ["$sessionId", ""] } }, 0] }, "$sessionId", { $toString: "$_id" }],
};

type CountRow = { _id: string | null; opens: number; people: number };

export async function getChatbotUsage(days: number, now = new Date()): Promise<ChatbotUsage> {
  const until = kstDate(now);
  const start = new Date(new Date(`${until}T00:00:00+09:00`).getTime() - (days - 1) * DAY_MS);
  const dates = Array.from({ length: days }, (_, index) => kstDate(new Date(start.getTime() + index * DAY_MS)));

  let byDay: CountRow[] = [];
  let total: CountRow | undefined;
  try {
    await connectDB();
    const [result] = (await EventLog.aggregate([
      {
        $match: {
          eventType: "visit",
          channel: "ownmall",
          createdAt: { $gte: start, $lte: now },
          $or: [{ "metadata.via": "cafe24" }, { "metadata.via": { $exists: false } }],
        },
      },
      {
        $facet: {
          byDay: [
            {
              $group: {
                _id: { $dateToString: { date: "$createdAt", format: "%Y-%m-%d", timezone: TIMEZONE } },
                opens: { $sum: 1 },
                people: { $addToSet: PERSON },
              },
            },
            { $project: { opens: 1, people: { $size: "$people" } } },
          ],
          total: [
            { $group: { _id: null, opens: { $sum: 1 }, people: { $addToSet: PERSON } } },
            { $project: { opens: 1, people: { $size: "$people" } } },
          ],
        },
      },
    ])) as Array<{ byDay: CountRow[]; total: CountRow[] }>;
    byDay = result?.byDay ?? [];
    total = result?.total?.[0];
  } catch {
    // DB 를 못 쓰면 0 으로 보여 준다(대시보드의 다른 지표와 같다).
  }

  const counts = new Map(byDay.map((row) => [row._id ?? "", row]));
  const daily = dates.map((date) => ({ date, opens: counts.get(date)?.opens ?? 0, people: counts.get(date)?.people ?? 0 }));
  const totalOpens = total?.opens ?? 0;
  const busiest = daily.reduce<ChatbotUsageDay | null>(
    (best, day) => (day.opens > 0 && (!best || day.opens > best.opens) ? day : best),
    null,
  );

  return {
    days,
    since: dates[0],
    until,
    totalOpens,
    totalPeople: total?.people ?? 0,
    averagePerDay: Math.round((totalOpens / days) * 10) / 10,
    today: daily[daily.length - 1],
    busiest,
    daily,
  };
}
