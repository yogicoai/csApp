import { randomBytes } from "node:crypto";
import type { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { LIVE_CHAT_IMAGE_MAX_BYTES, LIVE_CHAT_IMAGE_PATH, TALK_PHOTO_PREFIX } from "@/lib/liveChatOptions";
import { LiveChatImage } from "@/models/LiveChatImage";

// 상담원이 실시간 상담에서 보내는 사진 — 이 서버(DB)에 보관하고 토큰 주소로 내준다.
//  셀프가이드 고객 화면·어드민 화면은 이 주소로 사진을 보고, 네이버 톡톡은 이 주소에서 사진을 한 번 받아 간다(톡톡 문서: 외부에서 열리는 주소).
//  카카오는 파일을 톡브릿지로 바로 올린다(lib/kakaoTalk replyImageByKakao) — 보관본은 어드민 화면 표시용.

export type ChatImageType = "image/jpeg" | "image/png" | "image/gif";

export const CHAT_IMAGE_EXTENSION: Record<ChatImageType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
};

export const IMAGE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

// 파일 앞부분(형식 표시 바이트)으로 판별한다 — 파일 이름·브라우저가 붙인 형식은 믿지 않는다.
export function sniffImageType(bytes: Uint8Array): ChatImageType | "" {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && PNG_SIGNATURE.every((value, index) => bytes[index] === value)) return "image/png";
  if (bytes.length >= 6) {
    const head = String.fromCharCode(...bytes.subarray(0, 6));
    if (head === "GIF87a" || head === "GIF89a") return "image/gif";
  }
  return "";
}

// 업로드된 사진 확인 — 되면 { bytes, type }, 안 되면 사람이 읽을 문장({ error }).
// use: "send" = 실시간 상담에서 보내기, "upload" = FAQ 답변에 올리기(문장만 다르다).
export async function readChatImage(file: FormDataEntryValue | null, use: "send" | "upload" = "send") {
  const [pick, retry] = use === "send" ? ["보낼", "보내"] : ["올릴", "올려"];
  if (!(file instanceof File) || file.size === 0) return { error: `${pick} 사진을 골라 주세요.` } as const;
  if (file.size > LIVE_CHAT_IMAGE_MAX_BYTES) {
    const mb = (LIVE_CHAT_IMAGE_MAX_BYTES / 1_000_000).toFixed(1);
    return { error: `사진이 너무 커요(한 장 ${mb}MB까지). 크기를 줄여 다시 ${retry} 주세요.` } as const;
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = sniffImageType(bytes);
  if (!type) return { error: `JPG·PNG·GIF 사진만 ${pick} 수 있어요.` } as const;
  return { bytes, type } as const;
}

// 사진을 보관하고 대화에 남길 글("[사진] /api/live-chat-images/<토큰>")을 돌려준다.
export async function saveChatImage(chatId: Types.ObjectId | string, bytes: Buffer, type: ChatImageType) {
  await connectDB();
  const token = randomBytes(18).toString("base64url");
  await LiveChatImage.create({ token, chatId, contentType: type, size: bytes.length, data: bytes });
  const path = `${LIVE_CHAT_IMAGE_PATH}${token}`;
  return { token, path, text: `${TALK_PHOTO_PREFIX}${path}` };
}

// 외부(네이버 톡톡 서버)가 사진을 받아 갈 이 서버의 주소 — 상담원이 접속한 주소(Host) 기준.
// request.url 은 서버 안쪽 주소(localhost 등)로 올 수 있어 Host·X-Forwarded-* 를 먼저 본다.
export function publicOrigin(request: Request) {
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0].trim();
  const proto = (request.headers.get("x-forwarded-proto") ?? "").split(",")[0].trim();
  const fallback = new URL(request.url);
  if (!/^[A-Za-z0-9.-]+(:\d{1,5})?$/.test(host)) return fallback.origin;
  return `${proto === "https" || proto === "http" ? proto : fallback.protocol.replace(":", "")}://${host}`;
}

// 보관만 하고 대화에 남기지 못한 사진 지우기
export async function discardChatImage(token: string) {
  await LiveChatImage.deleteOne({ token }).catch(() => undefined);
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// 이 화면에서 보낸 사진 메시지("[사진] /api/live-chat-images/…")를 찾는 글 조건 — 메신저가 되돌려 준 사본과 짝지을 때 쓴다.
// 사본의 사진 주소가 우리 사진 주소면 그 사진만, 아니면(메신저 쪽 주소로 바뀌어 옴) 우리가 보낸 사진 아무거나.
export function sentPhotoTextFilter(echoUrl = "") {
  try {
    const path = new URL(echoUrl).pathname;
    if (path.startsWith(LIVE_CHAT_IMAGE_PATH)) return `${TALK_PHOTO_PREFIX}${path}`;
  } catch {
    // 주소가 아니면 아래 조건
  }
  return { $regex: `^${escapeRegExp(`${TALK_PHOTO_PREFIX}${LIVE_CHAT_IMAGE_PATH}`)}` };
}

// 보관한 사진 꺼내기 — 없거나(보관 기간 지남·영구 삭제) 토큰 형식이 틀리면 null.
export async function findChatImage(token: string) {
  if (!IMAGE_TOKEN_PATTERN.test(token)) return null;
  await connectDB();
  const doc = await LiveChatImage.findOne({ token }, { data: 1, contentType: 1 }).lean<{
    data?: Buffer | { buffer: ArrayBufferLike | Uint8Array };
    contentType?: string;
  } | null>();
  if (!doc?.data || !doc.contentType) return null;
  return { bytes: imageBytesOf(doc.data), contentType: doc.contentType };
}

// DB 에서 꺼낸 사진 바이트 → 응답에 쓸 Uint8Array. lean 으로 읽으면 Buffer 대신 BSON Binary 로 올 수 있다.
export function imageBytesOf(raw: Buffer | { buffer: ArrayBufferLike | Uint8Array }) {
  const source = Buffer.isBuffer(raw) ? raw : Buffer.from(raw.buffer instanceof Uint8Array ? raw.buffer : new Uint8Array(raw.buffer));
  const bytes = new Uint8Array(source.byteLength);
  bytes.set(source);
  return bytes;
}
