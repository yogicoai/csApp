import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { listAnswerMedia } from "@/lib/answerMedia";

// 사진·영상 관리 목록 — 답변에 넣은 사진·영상과 쓰는 곳.
export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  return NextResponse.json(await listAnswerMedia(), { headers: { "Cache-Control": "no-store" } });
}
