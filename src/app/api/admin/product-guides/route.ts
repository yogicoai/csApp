import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { connectDB } from "@/lib/db";
import { guideSchema, listProductGuides, parseKeywords, serializeProductGuide } from "@/lib/productGuides";
import { ProductGuide } from "@/models/ProductGuide";


export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  return NextResponse.json({ guides: await listProductGuides() });
}

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const parsed = guideSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "제목과 낱말을 확인해 주세요." }, { status: 400 });
  const keywords = parseKeywords(parsed.data.keywords);
  if (!keywords.length) return NextResponse.json({ error: "상품명에서 찾을 낱말을 하나 이상 넣어 주세요." }, { status: 400 });
  await connectDB();
  const doc = await ProductGuide.create({ ...parsed.data, keywords });
  return NextResponse.json({ guide: serializeProductGuide(doc.toObject()) }, { status: 201 });
}
