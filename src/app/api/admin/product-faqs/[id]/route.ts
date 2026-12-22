import { isValidObjectId } from "mongoose";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { deleteProductFaqRule, listProductFaqRules } from "@/lib/relatedFaqsServer";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, { params }: Params) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return NextResponse.json({ error: "없는 규칙이에요." }, { status: 404 });
  await deleteProductFaqRule(id);
  return NextResponse.json({ rules: await listProductFaqRules() });
}
