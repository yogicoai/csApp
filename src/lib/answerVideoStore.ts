import { randomBytes } from "node:crypto";
import { ANSWER_VIDEO_PATH, ANSWER_VIDEO_TOKEN, answerVideoLine } from "@/lib/answerVideos";
import { connectDB } from "@/lib/db";
import {
  ANSWER_VIDEO_FOLDER,
  DropboxError,
  deleteFile,
  fileMetadata,
  freePath,
  isAnswerVideoPath,
  temporaryLink,
  temporaryUploadLink,
} from "@/lib/dropbox";
import { AnswerVideo } from "@/models/AnswerVideo";

// 답변 영상(서버 전용) — 원본은 드롭박스 '셀프가이드 영상' 폴더, 앱 DB 에는 토큰·경로·드롭박스 파일 id 만.
//  올리기: 업로드 주소 받기(pending 기록) → 브라우저가 드롭박스에 바로 올림 → 다 올렸다고 알림(드롭박스에서 확인 후 ready)
//  보기: /api/answer-videos/<토큰> 이 드롭박스 임시 재생 주소(4시간)로 넘긴다 — 공개 공유 링크는 만들지 않는다.

const LINK_REUSE_MS = 3 * 60 * 60 * 1000; // 임시 재생 주소는 4시간짜리라 3시간까지만 다시 쓴다.
const PENDING_TTL_MS = 24 * 60 * 60 * 1000;
const DROPBOX_ID = /^id:[A-Za-z0-9_-]{1,128}$/;

type VideoDoc = { token: string; path: string; fileId?: string; link?: string; linkExpiresAt?: Date | null };

function kstStamp(now: Date) {
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  const month = `${kst.getUTCFullYear()}-${two(kst.getUTCMonth() + 1)}`;
  const stamp = `${kst.getUTCFullYear()}${two(kst.getUTCMonth() + 1)}${two(kst.getUTCDate())}-${two(kst.getUTCHours())}${two(kst.getUTCMinutes())}${two(kst.getUTCSeconds())}`;
  return { month, stamp };
}

/** 드롭박스에 둘 경로 — 폴더/YYYY-MM/YYYYMMDD-HHmmss_원래이름.mp4(한국 시간).
 *  MOV 도 .mp4 로 둔다 — 상자 구조가 같아 그대로 재생되고, 드롭박스 임시 주소가 video/mp4 로 내준다. */
export function answerVideoDropboxPath(fileName: string, now = new Date()) {
  const { month, stamp } = kstStamp(now);
  // 드롭박스 경로에 못 쓰는 글자(\ / : * ? " < > | 와 제어 문자)는 띄어쓰기로 바꾼다.
  const cleaned = Array.from(fileName.replace(/\.[^.]*$/, ""))
    .map((char) => (char.charCodeAt(0) < 32 || '\\/:*?"<>|'.includes(char) ? " " : char))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  const base = Array.from(cleaned).slice(0, 60).join("").trim() || "영상";
  return `${ANSWER_VIDEO_FOLDER}/${month}/${stamp}_${base}.mp4`;
}

// 드롭박스에서 이 영상을 가리키는 값 — 파일 id 가 있으면 id(이름을 바꾸거나 옮겨도 그대로), 없으면 처음 올린 경로.
function dropboxTarget(doc: VideoDoc) {
  return doc.fileId && DROPBOX_ID.test(doc.fileId) ? doc.fileId : doc.path;
}

// 드롭박스 파일 지우기 — 지금도 '셀프가이드 영상' 폴더 안에 있을 때만. CS 가 다른 폴더로 옮겨 둔 파일은 건드리지 않는다.
async function deleteDropboxCopy(doc: VideoDoc) {
  if (!isAnswerVideoPath(doc.path)) return;
  const target = dropboxTarget(doc);
  if (target === doc.path) {
    await deleteFile(doc.path);
    return;
  }
  const now = await fileMetadata(target);
  if (now && isAnswerVideoPath(now.path)) await deleteFile(target);
}

// 올리다 멈춘 지 하루 넘은 기록 정리(드롭박스에 남은 파일도 함께) — 답변 줄은 다 올린 뒤에만 생기므로 쓰는 곳이 없다.
async function dropStalePending() {
  const stale = await AnswerVideo.find(
    { status: "pending", createdAt: { $lt: new Date(Date.now() - PENDING_TTL_MS) } },
    { token: 1, path: 1, fileId: 1 },
  ).lean<VideoDoc[]>();
  for (const doc of stale) {
    await deleteDropboxCopy(doc).catch(() => undefined);
    await AnswerVideo.deleteOne({ token: doc.token });
  }
}

/** 업로드 시작 — 비어 있는 경로를 정해 드롭박스 임시 업로드 주소(1시간)를 받고, pending 기록을 남긴다. */
export async function startAnswerVideoUpload(fileName: string, size: number) {
  await connectDB();
  await dropStalePending().catch((error) => console.warn("[answer-video] 멈춘 업로드 정리 실패", error));
  const path = await freePath(answerVideoDropboxPath(fileName));
  const link = await temporaryUploadLink(path);
  const token = randomBytes(18).toString("base64url");
  await AnswerVideo.create({ token, path, name: Array.from(fileName).slice(0, 200).join(""), size, status: "pending" });
  return { token, link };
}

/** 업로드 끝 — 드롭박스에 실제로 올라갔는지 확인하고 답변에 넣을 줄을 돌려준다. 없는 토큰이면 null. */
export async function finishAnswerVideoUpload(token: string, origin: string) {
  if (!ANSWER_VIDEO_TOKEN.test(token)) return null;
  await connectDB();
  const doc = await AnswerVideo.findOne({ token }, { token: 1, path: 1 }).lean<VideoDoc | null>();
  if (!doc || !isAnswerVideoPath(doc.path)) return null;
  const uploaded = await fileMetadata(doc.path);
  if (!uploaded) return { error: "드롭박스에서 영상을 찾지 못했어요. 다시 올려 주세요." };
  const fileId = DROPBOX_ID.test(uploaded.id) ? uploaded.id : "";
  await AnswerVideo.updateOne({ token }, { $set: { status: "ready", size: uploaded.size, fileId } });
  const url = `${origin}${ANSWER_VIDEO_PATH}${token}`;
  return { url, line: answerVideoLine(url) };
}

/** 고객 화면 재생 주소 — 다 올린(ready) 영상만. 없거나 드롭박스에서 지워졌으면 null. */
export async function answerVideoPlayLink(token: string) {
  if (!ANSWER_VIDEO_TOKEN.test(token)) return null;
  await connectDB();
  const doc = await AnswerVideo.findOne(
    { token, status: "ready" },
    { token: 1, path: 1, fileId: 1, link: 1, linkExpiresAt: 1 },
  ).lean<VideoDoc | null>();
  if (!doc || !isAnswerVideoPath(doc.path)) return null;
  if (doc.link && doc.linkExpiresAt && new Date(doc.linkExpiresAt).getTime() > Date.now()) return doc.link;
  let link: string;
  try {
    link = await temporaryLink(dropboxTarget(doc));
  } catch (error) {
    if (error instanceof DropboxError && error.message.includes("not_found")) return null;
    throw error;
  }
  await AnswerVideo.updateOne({ token }, { $set: { link, linkExpiresAt: new Date(Date.now() + LINK_REUSE_MS) } });
  return link;
}

/** 영상 지우기(드롭박스 파일 + 기록). 없는 토큰이면 false. */
export async function deleteAnswerVideo(token: string) {
  if (!ANSWER_VIDEO_TOKEN.test(token)) return false;
  await connectDB();
  const doc = await AnswerVideo.findOne({ token }, { token: 1, path: 1, fileId: 1 }).lean<VideoDoc | null>();
  if (!doc) return false;
  await deleteDropboxCopy(doc);
  await AnswerVideo.deleteOne({ token });
  return true;
}
