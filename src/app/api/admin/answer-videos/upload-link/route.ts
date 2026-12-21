import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/adminAuth";
import { startAnswerVideoUpload } from "@/lib/answerVideoStore";
import { DropboxError, isDropboxConfigured } from "@/lib/dropbox";
import { videoFileProblem } from "@/lib/videoFile";

// 답변 영상을 드롭박스에 바로 올릴 임시 주소 — 브라우저가 이 주소로 올린 뒤 POST /api/admin/answer-videos/<토큰>/done 을 부른다.
// 파일이 우리 서버를 거치지 않아 Vercel 요청 크기 제한(4.5MB)에 걸리지 않는다(녹음 올리기와 같은 방식).
const schema = z.object({
  fileName: z.string().trim().min(1).max(200),
  size: z.number().int().positive(),
});

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  if (!isDropboxConfigured()) return NextResponse.json({ error: "드롭박스 연결 설정이 없어 영상을 올릴 수 없어요." }, { status: 409 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "파일 정보를 확인해 주세요." }, { status: 400 });
  const problem = videoFileProblem(parsed.data.fileName, parsed.data.size);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  try {
    return NextResponse.json(await startAnswerVideoUpload(parsed.data.fileName, parsed.data.size));
  } catch (error) {
    console.warn("[answer-video] 드롭박스 업로드 주소 실패", error);
    const message = error instanceof DropboxError ? error.message : "드롭박스 업로드 주소를 받지 못했어요.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
