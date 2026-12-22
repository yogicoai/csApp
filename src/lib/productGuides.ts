// 내 제품 맞춤 안내 — 추천 표(ProductGuide) 읽기·맞추기(서버 전용).
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { type CatalogIndex, GUIDE_GRADES, guideMatches } from "@/lib/productGrade";
import { ProductGuide } from "@/models/ProductGuide";

export type ProductGuideView = {
  id: string;
  title: string;
  keywords: string[];
  grade: string;
  minMonths: number;
  maxMonths: number;
  answer: string;
  order: number;
  active: boolean;
  updatedAt: string;
};

type ProductGuideRecord = {
  _id: unknown;
  title: string;
  keywords?: string[];
  grade?: string;
  minMonths?: number;
  maxMonths?: number;
  answer?: string;
  order?: number;
  active?: boolean;
  updatedAt?: Date;
};

export function serializeProductGuide(doc: ProductGuideRecord): ProductGuideView {
  return {
    id: String(doc._id),
    title: doc.title,
    keywords: doc.keywords ?? [],
    grade: doc.grade ?? "",
    minMonths: doc.minMonths ?? 0,
    maxMonths: doc.maxMonths ?? 0,
    answer: doc.answer ?? "",
    order: doc.order ?? 0,
    active: doc.active !== false,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : "",
  };
}

export async function listProductGuides(onlyActive = false) {
  await connectDB();
  const docs = await ProductGuide.find(onlyActive ? { active: true } : {})
    .sort({ order: 1, createdAt: 1 })
    .lean<ProductGuideRecord[]>();
  return docs.map(serializeProductGuide);
}

export function parseKeywords(value: string | string[]) {
  const list = Array.isArray(value) ? value : value.split(/[,\n]/);
  return Array.from(new Set(list.map((item) => item.trim()).filter(Boolean))).slice(0, 30);
}

// 상품 글자에 낱말이 맞고 등급·구매 후 기간 조건도 맞는 안내만 고른다(monthsSince: 구매 후 개월, 모르면 null).
//  catalog: 제품 이름 목록(없으면 낱말이 들어 있기만 하면 맞음).
export function matchGuides(
  guides: ProductGuideView[],
  productText: string,
  productGrade: string,
  monthsSince?: number | null,
  catalog: CatalogIndex | null = null,
) {
  return guides.filter((guide) => guideMatches(guide, productText, productGrade, monthsSince, catalog));
}

// 관리자 화면에서 받는 안내 한 줄 — 추가할 때는 빈 칸을 기본값으로 채우고,
// 수정할 때는 보낸 칸만 바꾼다(zod 4 는 partial 에도 기본값을 넣으므로 기본값 없는 모양을 따로 둔다).
const guideFields = {
  title: z.string().trim().min(1).max(80),
  keywords: z.union([z.string(), z.array(z.string())]),
  grade: z.enum(GUIDE_GRADES),
  minMonths: z.coerce.number().int().min(0).max(240),
  maxMonths: z.coerce.number().int().min(0).max(240),
  answer: z.string().max(5000),
  order: z.coerce.number().int().min(0).max(9999),
  active: z.boolean(),
};

export const guideSchema = z.object({
  ...guideFields,
  grade: guideFields.grade.default(""),
  minMonths: guideFields.minMonths.default(0),
  maxMonths: guideFields.maxMonths.default(0),
  answer: guideFields.answer.default(""),
  order: guideFields.order.default(0),
  active: guideFields.active.default(true),
});

export const guideUpdateSchema = z.object(guideFields).partial();
