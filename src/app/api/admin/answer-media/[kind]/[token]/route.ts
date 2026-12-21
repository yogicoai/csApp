import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/adminAuth";
import { deleteAnswerMedia, renameAnswerMedia } from "@/lib/answerMedia";
import { DropboxError } from "@/lib/dropbox";

type Params = { params: Promise<{ kind: string; token: string }> };

const KINDS = { images: "image", videos: "video" } as const;

const renameSchema = z.object({ name: z.string().trim().min(1).max(80) });

// 보관함 이름 바꾸기
export async function PATCH(request: Request, { params }: Params) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { kind, token } = await params;
  const mediaKind = KINDS[kind as keyof typeof KINDS];
  if (!mediaKind || !/^[A-Za-z0-9_-]{16,64}$/.test(token)) return NextResponse.json({ error: "없는 항목이에요." }, { status: 404 });
  const parsed = renameSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "이름을 1~80자로 적어 주세요." }, { status: 400 });
  if (!(await renameAnswerMedia(mediaKind, token, parsed.data.name))) return NextResponse.json({ error: "없는 항목이에요." }, { status: 404 });
  return NextResponse.json({ name: parsed.data.name });
}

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
