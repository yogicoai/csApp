import { FAQ_IMAGE_PATH } from "@/lib/answerImages";
import { deleteAnswerVideo } from "@/lib/answerVideoStore";
import { connectDB } from "@/lib/db";
import { isDropboxConfigured } from "@/lib/dropbox";
import { NOTICE_BRANDS } from "@/lib/leaveNotice";
import { openPeriods } from "@/lib/leaveNoticeServer";
import { collectMediaUses, MEDIA_WHERE_LABEL, type MediaItem, type MediaKind, type MediaList, type MediaSource } from "@/lib/mediaUses";
import { AnswerVideo } from "@/models/AnswerVideo";
import { Claim } from "@/models/Claim";
import { Faq } from "@/models/Faq";
import { FaqImage } from "@/models/FaqImage";
import { LiveChatSnippet } from "@/models/LiveChatSnippet";
import { ProductGuide } from "@/models/ProductGuide";

// 사진·영상 관리(서버 전용) — 답변에 넣은 사진(앱 DB)·영상(드롭박스)을 모아 어디서 쓰는지 보여 주고, 안 쓰는 것만 지운다.
//  쓰는 곳: FAQ(보관된 FAQ 는 '지금 안 보임'), 응대 자산(클레임), 제품 맞춤 안내, 실시간 상담 자주 쓰는 답변,
//  연차 관리 휴무 팝업에 직접 올린 이미지(상담이 다시 열리기 전 휴무만 — 지난 휴무의 이미지는 안 쓰는 것으로 본다).

const HAS_MEDIA = /\/api\/(faq-images|answer-videos)\//;

function short(text: string, max = 60) {
  const chars = Array.from(text.replace(/\s+/g, " ").trim());
  return chars.length > max ? `${chars.slice(0, max).join("")}…` : chars.join("");
}

type TextDoc = Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" ? value : "");

// 사진·영상 주소가 들어 있는 답변만 읽는다.
async function mediaSources(): Promise<MediaSource[]> {
  const [faqs, claims, guides, snippets] = await Promise.all([
    Faq.find({ answer: HAS_MEDIA }, { question: 1, answer: 1, status: 1 }).lean<TextDoc[]>(),
    Claim.find({ $or: [{ answer: HAS_MEDIA }, { csAnswer: HAS_MEDIA }] }, { situation: 1, answer: 1, csAnswer: 1 }).lean<TextDoc[]>(),
    ProductGuide.find({ answer: HAS_MEDIA }, { title: 1, answer: 1 }).lean<TextDoc[]>(),
    LiveChatSnippet.find({ body: HAS_MEDIA }, { title: 1, body: 1 }).lean<TextDoc[]>(),
  ]);
  return [
    ...faqs.map((doc) => ({ where: "faq" as const, title: short(text(doc.question)), live: doc.status !== "archived", text: text(doc.answer) })),
    ...claims.map((doc) => ({ where: "claim" as const, title: short(text(doc.situation)), live: true, text: `${text(doc.answer)}\n${text(doc.csAnswer)}` })),
    ...guides.map((doc) => ({ where: "guide" as const, title: short(text(doc.title)), live: true, text: text(doc.answer) })),
    ...snippets.map((doc) => ({ where: "snippet" as const, title: short(text(doc.title)), live: true, text: text(doc.body) })),
    // 휴무 팝업은 브랜드(요기보·샐리필)마다 이미지가 따로 — 쓰는 곳 제목에 브랜드를 붙인다
    ...(await openPeriods()).flatMap((period) =>
      NOTICE_BRANDS.filter(({ key }) => period.images[key]).map(({ key, label }) => ({
        where: "leave" as const,
        title: `${period.dateLabel} · ${label}`,
        live: true,
        text: `${FAQ_IMAGE_PATH}${period.images[key]}`,
      })),
    ),
  ];
}

const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : typeof value === "string" ? value : "");

/** 관리 화면 목록 — 최근에 올린 것부터. 사진 내용(data)은 읽지 않는다. */
export async function listAnswerMedia(): Promise<MediaList> {
  await connectDB();
  const [sources, images, videos] = await Promise.all([
    mediaSources(),
    FaqImage.find({}, { token: 1, name: 1, size: 1, contentType: 1, createdAt: 1 }).sort({ createdAt: -1 }).lean<TextDoc[]>(),
    AnswerVideo.find({ status: "ready" }, { token: 1, name: 1, size: 1, createdAt: 1 }).sort({ createdAt: -1 }).lean<TextDoc[]>(),
  ]);
  const uses = collectMediaUses(sources);
  const item = (kind: MediaKind, doc: TextDoc, contentType: string): MediaItem => ({
    kind,
    token: text(doc.token),
    name: text(doc.name),
    size: typeof doc.size === "number" ? doc.size : 0,
    contentType,
    createdAt: iso(doc.createdAt),
    uses: uses.get(`${kind}:${text(doc.token)}`) ?? [],
  });
  return {
    videos: videos.map((doc) => item("video", doc, "video/mp4")),
    images: images.map((doc) => item("image", doc, text(doc.contentType))),
    dropbox: isDropboxConfigured(),
  };
}

/** 보관함에서 찾을 이름 바꾸기 — 주소(토큰)는 그대로라 쓰는 답변에는 영향이 없다. 드롭박스 파일 이름도 바꾸지 않는다. */
export async function renameAnswerMedia(kind: MediaKind, token: string, name: string) {
  await connectDB();
  const result =
    kind === "image" ? await FaqImage.updateOne({ token }, { $set: { name } }) : await AnswerVideo.updateOne({ token, status: "ready" }, { $set: { name } });
  return result.matchedCount > 0;
}

/** 지우기 — 지금 보이는 답변에서 쓰고 있으면 막는다(보관된 FAQ 에만 있으면 지울 수 있다). */
export async function deleteAnswerMedia(kind: MediaKind, token: string): Promise<{ ok: true } | { error: string; status: number }> {
  await connectDB();
  const live = (collectMediaUses(await mediaSources()).get(`${kind}:${token}`) ?? []).filter((use) => use.live);
  if (live.length) {
    const where = live.map((use) => `${MEDIA_WHERE_LABEL[use.where]} ‘${use.title}’`).join(", ");
    const leave = live.filter((use) => use.where === "leave").length;
    const hint =
      leave === 0
        ? "그 답변에서 줄을 먼저 지워 주세요."
        : leave === live.length
          ? "연차 관리에서 그 휴무 팝업을 기본 안내나 다른 이미지로 바꾼 뒤 지워 주세요."
          : "답변에서 줄을 지우고, 연차 관리에서 휴무 팝업도 기본 안내나 다른 이미지로 바꾼 뒤 지워 주세요.";
    return { error: `쓰는 곳이 있어 지울 수 없어요: ${where}. ${hint}`, status: 409 };
  }
  if (kind === "image") {
    const result = await FaqImage.deleteOne({ token });
    return result.deletedCount ? { ok: true } : { error: "없는 사진이에요.", status: 404 };
  }
  return (await deleteAnswerVideo(token)) ? { ok: true } : { error: "없는 영상이에요.", status: 404 };
}
