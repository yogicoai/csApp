import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { deleteAnswerMedia } from "@/lib/answerMedia";
import { DropboxError } from "@/lib/dropbox";

type Params = { params: Promise<{ kind: string; token: string }> };

const KINDS = { images: "image", videos: "video" } as const;

// 사진·영상 지우기 — 지금 보이는 답변에서 쓰고 있으면 409. 영상은 드롭박스 파일도 지운다(드롭박스 '삭제된 파일'에서 되살릴 수 있음).
export async function DELETE(_request: Request, { params }: Params) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { kind, token } = await params;
  const mediaKind = KINDS[kind as keyof typeof KINDS];
  if (!mediaKind || !/^[A-Za-z0-9_-]{16,64}$/.test(token)) return NextResponse.json({ error: "없는 항목이에요." }, { status: 404 });
  try {
    const result = await deleteAnswerMedia(mediaKind, token);
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.warn("[answer-media] 지우기 실패", error);
    const message = error instanceof DropboxError ? error.message : "지우지 못했어요.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
