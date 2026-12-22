import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { listProductFaqRules, ruleSchema, saveProductFaqRule } from "@/lib/relatedFaqsServer";

// 내 제품 맞춤 안내 — '이 제품 관련 자주 묻는 질문' CS 규칙(낱말 → 추가·빼기).
export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  return NextResponse.json({ rules: await listProductFaqRules() });
}

// 저장 — 같은 낱말이면 덮어쓰고, 추가·빼기가 둘 다 비면 지운다.
export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const parsed = ruleSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "낱말과 FAQ 를 확인해 주세요." }, { status: 400 });
  const rule = await saveProductFaqRule(parsed.data);
  return NextResponse.json({ rule, rules: await listProductFaqRules() });
}
