import { isValidObjectId } from "mongoose";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { connectDB } from "@/lib/db";
import { guideUpdateSchema, parseKeywords, serializeProductGuide } from "@/lib/productGuides";
import { ProductGuide } from "@/models/ProductGuide";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return NextResponse.json({ error: "없는 안내예요." }, { status: 404 });
  const parsed = guideUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "입력을 확인해 주세요." }, { status: 400 });
  const update: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.keywords !== undefined) {
    update.keywords = parseKeywords(parsed.data.keywords);
    if (!(update.keywords as string[]).length) return NextResponse.json({ error: "낱말을 하나 이상 넣어 주세요." }, { status: 400 });
  }
  await connectDB();
  const doc = await ProductGuide.findByIdAndUpdate(id, update, { new: true }).lean();
  if (!doc) return NextResponse.json({ error: "없는 안내예요." }, { status: 404 });
  return NextResponse.json({ guide: serializeProductGuide(doc as never) });
}

export async function DELETE(_request: Request, { params }: Params) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await params;
  if (!isValidObjectId(id)) return NextResponse.json({ error: "없는 안내예요." }, { status: 404 });
  await connectDB();
  await ProductGuide.findByIdAndDelete(id);
  return NextResponse.json({ ok: true });
}
