import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { getChatbotUsage, normalizeUsageDays } from "@/lib/chatbotUsage";

// 자사몰 챗봇 하루 열림 — 대시보드 '자사몰 챗봇' 패널(최근 7·30·90일).
export async function GET(request: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const days = normalizeUsageDays(request.nextUrl.searchParams.get("days"));
  return NextResponse.json(await getChatbotUsage(days));
}
