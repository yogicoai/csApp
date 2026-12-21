import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { shareOrigin } from "@/lib/appUrl";
import { finishAnswerVideoUpload } from "@/lib/answerVideoStore";
import { DropboxError } from "@/lib/dropbox";
import { publicOrigin } from "@/lib/liveChatImages";

type Params = { params: Promise<{ token: string }> };

// 영상을 드롭박스에 다 올렸다는 알림 — 드롭박스에서 파일을 확인한 뒤 답변에 넣을 줄("영상: https://<서버>/api/answer-videos/<토큰>")을 돌려준다.
export async function POST(request: Request, { params }: Params) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { token } = await params;
  try {
    const result = await finishAnswerVideoUpload(token, shareOrigin(publicOrigin(request)));
    if (!result) return NextResponse.json({ error: "올리던 영상을 찾지 못했어요. 다시 올려 주세요." }, { status: 404 });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: 409 });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.warn("[answer-video] 업로드 확인 실패", error);
    const message = error instanceof DropboxError ? error.message : "올린 영상을 확인하지 못했어요.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
