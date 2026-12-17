import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { saveFaqImage } from "@/lib/faqImages";
import { publicOrigin, readChatImage } from "@/lib/liveChatImages";

// FAQ 관리에서 답변에 넣을 사진 한 장을 올린다(multipart: file).
// 돌려준 줄("사진: https://<서버>/api/faq-images/<토큰>")을 화면이 답변 글에 끼워 넣고, 답변을 저장하면 고객 화면에 사진이 보인다.
// 연차 관리의 휴무 팝업 '이미지 직접 등록'도 여기로 올린 뒤 토큰을 휴무일에 연결한다.
export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "사진을 받지 못했어요. 다시 올려 주세요." }, { status: 400 });
  const image = await readChatImage(form.get("file"), "upload");
  if ("error" in image) return NextResponse.json({ error: image.error }, { status: 400 });

  const saved = await saveFaqImage(image.bytes, image.type, publicOrigin(request));
  return NextResponse.json({ token: saved.token, url: saved.url, line: saved.line }, { status: 201 });
}
