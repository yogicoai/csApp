import QRCode from "qrcode";
import { connectDB } from "@/lib/db";
import {
  DEFAULT_LEAVE_NOTICE,
  isNoticeShowing,
  type LeaveDay,
  type LeaveNoticeSettings,
  type LeavePeriod,
  leavePeriods,
  NOTES_MAX,
  popupHtml,
  resumeAt,
  SAMPLE_PERIOD_ID,
  samplePeriod,
} from "@/lib/leaveNotice";
import { kstToday, shiftDay } from "@/lib/liveChatHours";
import { FaqImage } from "@/models/FaqImage";
import { LeaveNoticeSetting } from "@/models/LeaveNoticeSetting";
import { LiveChatClosure } from "@/models/LiveChatClosure";

// 홈페이지 휴무 팝업 — 서버 쪽(문구 설정·휴무 기간 읽기·QR·HTML). 계산 규칙은 lib/leaveNotice.

type SettingDoc = Partial<LeaveNoticeSettings> | null;

// 저장된 문구에 빈 값이 있으면 기본 문구로 채운다(QR 주소는 비우면 QR 없이).
// 예전에 저장한 leadDays(며칠 전부터 노출)는 더 이상 쓰지 않는다 — 팝업은 휴무 첫날부터만 뜬다(lib/leaveNotice).
export function mergeNoticeSettings(doc: SettingDoc): LeaveNoticeSettings {
  const fallback = DEFAULT_LEAVE_NOTICE;
  return {
    title: doc?.title?.trim() || fallback.title,
    body: doc?.body?.trim() || fallback.body,
    resumePrefix: doc?.resumePrefix?.trim() || fallback.resumePrefix,
    notes: Array.isArray(doc?.notes)
      ? doc.notes.slice(0, NOTES_MAX).map((note) => ({ text: String(note.text ?? ""), highlight: Boolean(note.highlight) }))
      : fallback.notes,
    qrUrl: typeof doc?.qrUrl === "string" ? doc.qrUrl.trim() : fallback.qrUrl,
  };
}

export async function getNoticeSettings() {
  await connectDB();
  return mergeNoticeSettings(await LeaveNoticeSetting.findById("default").lean<SettingDoc>());
}

// 아직 끝나지 않은(상담이 다시 열리기 전) 휴무 기간 — 진행 중인 기간이 며칠 전부터 이어졌을 수 있어 조금 앞부터 읽는다.
export async function openPeriods(now = new Date()) {
  await connectDB();
  const today = kstToday();
  const docs = await LiveChatClosure.find({ date: { $gte: shiftDay(today, -31), $lte: shiftDay(today, 120) } })
    .select({ date: 1, type: 1, popup: 1, noticeImage: 1 })
    .lean<Array<{ date: string; type?: string; popup?: boolean; noticeImage?: string }>>();
  const days: LeaveDay[] = docs.map((doc) => ({
    date: doc.date,
    type: doc.type === "am" || doc.type === "pm" ? doc.type : "full",
    popup: doc.popup !== false,
    image: typeof doc.noticeImage === "string" ? doc.noticeImage : "",
  }));
  return leavePeriods(days).filter((period) => resumeAt(period) > now);
}

// 올린 팝업 이미지 가운데 이미 지워진 것(토큰) — 그런 휴무는 깨진 그림 대신 기본 안내로 띄운다.
export async function missingNoticeImages(periods: LeavePeriod[]) {
  const tokens = [...new Set(periods.map((period) => period.image).filter(Boolean))];
  if (!tokens.length) return new Set<string>();
  await connectDB();
  const found = await FaqImage.find({ token: { $in: tokens } }, { token: 1 }).lean<Array<{ token: string }>>();
  const have = new Set(found.map((doc) => doc.token));
  return new Set(tokens.filter((token) => !have.has(token)));
}

// 화면·이미지가 고른 휴무 기간 — SAMPLE_PERIOD_ID 는 예정된 휴무가 없을 때의 예시
export async function findNoticePeriod(id: string) {
  if (id === SAMPLE_PERIOD_ID) return samplePeriod(kstToday());
  return (await openPeriods()).find((period) => period.id === id) ?? null;
}

export async function noticeQrSvg(url: string) {
  return url ? QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M" }) : "";
}

// origin: 이미지 팝업의 그림 주소에 붙일 이 서버 주소(홈페이지는 다른 도메인이라 절대 주소)
export async function buildNoticeHtml(period: LeavePeriod, settings: LeaveNoticeSettings, origin: string) {
  return popupHtml(period, settings, period.image ? "" : await noticeQrSvg(settings.qrUrl), origin);
}

// 지금 홈페이지에 띄울 팝업 — 노출 중인 기간 가운데 가장 이른 것 하나
export async function currentLeaveNotice(origin: string, now = new Date()) {
  const settings = await getNoticeSettings();
  const found = (await openPeriods(now)).find((item) => isNoticeShowing(item, now));
  if (!found) return null;
  const period = (await missingNoticeImages([found])).has(found.image) ? { ...found, image: "" } : found;
  return { period, html: await buildNoticeHtml(period, settings, origin) };
}
