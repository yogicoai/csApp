import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/adminAuth";
import { connectDB } from "@/lib/db";
import { FAQ_IMAGE_PATH } from "@/lib/answerImages";
import {
  DEFAULT_NOTICES,
  isNoticeShowing,
  type LeavePeriod,
  NOTES_MAX,
  NOTICE_BRANDS,
  type NoticeBrand,
  popupHtml,
  resumeAt,
  samplePeriod,
  withBrandImage,
} from "@/lib/leaveNotice";
import {
  BRAND_SETTING_ID,
  getAllNoticeSettings,
  mergeNoticeSettings,
  missingNoticeImages,
  noticeQrSvg,
  openPeriods,
} from "@/lib/leaveNoticeServer";
import { kstToday } from "@/lib/liveChatHours";
import { publicOrigin } from "@/lib/liveChatImages";
import { LeaveNoticeSetting } from "@/models/LeaveNoticeSetting";

// 연차 관리 '홈페이지 휴무 팝업' — 브랜드(요기보·샐리필)별 문구 설정 + 끝나지 않은 휴무 기간별 미리보기(HTML)와 지금 노출 중인지.
// 예정된 휴무가 없으면 예시 기간(sample)을 같이 줘서 화면이 어떤 모습으로 뜨는지 보여 준다.
// 기간마다 브랜드별로 팝업 방식(image: 직접 올린 이미지 토큰, 비면 기본 안내)과 그 이미지가 지워졌는지(imageMissing — 그러면 기본 안내로 뜸)를 준다.
export async function GET(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const [settings, periods] = await Promise.all([getAllNoticeSettings(), openPeriods()]);
    const [qrYogibo, qrSallyfeel, missing] = await Promise.all([
      noticeQrSvg(settings.yogibo.qrUrl),
      noticeQrSvg(settings.sallyfeel.qrUrl),
      missingNoticeImages(periods),
    ]);
    const qr: Record<NoticeBrand, string> = { yogibo: qrYogibo, sallyfeel: qrSallyfeel };
    const origin = publicOrigin(request);
    const brandView = (period: LeavePeriod, brand: NoticeBrand) => {
      const image = period.images[brand];
      const imageMissing = Boolean(image) && missing.has(image);
      return {
        image,
        imageMissing,
        imageUrl: image && !imageMissing ? `${FAQ_IMAGE_PATH}${image}` : "",
        html: popupHtml(imageMissing ? withBrandImage(period, brand, "") : period, brand, settings[brand], qr[brand], origin),
      };
    };
    const view = (period: LeavePeriod, showing: boolean) => ({
      ...period,
      showing,
      until: resumeAt(period).toISOString(),
      brands: Object.fromEntries(NOTICE_BRANDS.map(({ key }) => [key, brandView(period, key)])) as Record<
        NoticeBrand,
        ReturnType<typeof brandView>
      >,
    });
    return NextResponse.json({
      settings,
      defaults: DEFAULT_NOTICES,
      periods: periods.map((period) => view(period, isNoticeShowing(period))),
      sample: periods.length ? null : view(samplePeriod(kstToday()), false),
    });
  } catch {
    return NextResponse.json({ error: "휴무 팝업 정보를 불러오지 못했어요." }, { status: 503 });
  }
}

// leadDays(며칠 전부터 노출)는 더 이상 받지 않는다 — 팝업은 휴무 첫날부터만 뜬다. 예전 화면이 보내도 무시된다.
const settingsSchema = z.object({
  brand: z.enum(["yogibo", "sallyfeel"]).optional(), // 없으면 요기보(예전 화면 호환)
  title: z.string().trim().max(60),
  body: z.string().trim().max(600),
  resumePrefix: z.string().trim().max(30),
  notes: z.array(z.object({ text: z.string().trim().max(200), highlight: z.boolean() })).max(NOTES_MAX),
  qrUrl: z.union([z.literal(""), z.string().trim().max(300).regex(/^https?:\/\/[^\s<>"']+$/)]),
});

// 문구 저장(브랜드별) — 비운 칸은 그 브랜드 기본 문구로 돌아간다(QR 주소는 비우면 QR 없이).
export async function PUT(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const parsed = settingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "문구를 확인해 주세요(QR 주소는 https:// 로 시작)." }, { status: 400 });
  await connectDB();
  const { brand: givenBrand, ...fields } = parsed.data;
  const brand: NoticeBrand = givenBrand ?? "yogibo";
  const saved = await LeaveNoticeSetting.findOneAndUpdate(
    { _id: BRAND_SETTING_ID[brand] },
    { $set: { ...fields, notes: fields.notes.filter((note) => note.text) } },
    { upsert: true, returnDocument: "after" },
  ).lean();
  return NextResponse.json({ brand, settings: mergeNoticeSettings(saved as Parameters<typeof mergeNoticeSettings>[0], brand) });
}
