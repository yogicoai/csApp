import { randomBytes } from "node:crypto";
import { FAQ_IMAGE_PATH, faqImageLine } from "@/lib/answerImages";
import { connectDB } from "@/lib/db";
import { type ChatImageType, IMAGE_TOKEN_PATTERN, imageBytesOf } from "@/lib/liveChatImages";
import { FaqImage } from "@/models/FaqImage";

// FAQ 답변에 넣는 사진 — 이 서버(DB)에 보관하고 토큰 주소로 내준다(외부 FTP·저장소 없이).

// 사진을 보관하고 답변에 넣을 줄("사진: https://<서버>/api/faq-images/<토큰>")을 돌려준다.
export async function saveFaqImage(bytes: Buffer, type: ChatImageType, origin: string, name = "") {
  await connectDB();
  const token = randomBytes(18).toString("base64url");
  await FaqImage.create({ token, name, contentType: type, size: bytes.length, data: bytes });
  const url = `${origin}${FAQ_IMAGE_PATH}${token}`;
  return { token, url, line: faqImageLine(url) };
}

// 보관한 사진 꺼내기 — 없거나 토큰 형식이 틀리면 null.
export async function findFaqImage(token: string) {
  if (!IMAGE_TOKEN_PATTERN.test(token)) return null;
  await connectDB();
  const doc = await FaqImage.findOne({ token }, { data: 1, contentType: 1 }).lean<{
    data?: Buffer | { buffer: ArrayBufferLike | Uint8Array };
    contentType?: string;
  } | null>();
  if (!doc?.data || !doc.contentType) return null;
  return { bytes: imageBytesOf(doc.data), contentType: doc.contentType };
}
