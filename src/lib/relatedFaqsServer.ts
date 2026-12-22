// '이 제품 관련 자주 묻는 질문' — CS 규칙 읽기·저장(서버 전용).
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { squash } from "@/lib/productGrade";
import type { RelatedFaqRule } from "@/lib/relatedFaqs";
import { ProductFaqRule } from "@/models/ProductFaqRule";

export type ProductFaqRuleView = RelatedFaqRule & { id: string; updatedAt: string };

type RuleRecord = { _id: unknown; word: string; add?: string[]; hide?: string[]; updatedAt?: Date };

function serialize(doc: RuleRecord): ProductFaqRuleView {
  return {
    id: String(doc._id),
    word: doc.word,
    add: doc.add ?? [],
    hide: doc.hide ?? [],
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : "",
  };
}

export async function listProductFaqRules(): Promise<ProductFaqRuleView[]> {
  await connectDB();
  const docs = await ProductFaqRule.find({}).sort({ word: 1 }).lean<RuleRecord[]>();
  return docs.map(serialize);
}

const ids = z.array(z.string().regex(/^[0-9a-f]{24}$/i)).max(50);

export const ruleSchema = z.object({
  word: z.string().trim().min(1).max(40),
  add: ids.default([]),
  hide: ids.default([]),
});

// 같은 낱말(띄어쓰기·대소문자 무시)이면 한 줄로 덮어쓴다. 추가·빼기가 둘 다 비면 지운다.
export async function saveProductFaqRule(input: z.infer<typeof ruleSchema>) {
  await connectDB();
  const add = Array.from(new Set(input.add));
  const hide = Array.from(new Set(input.hide.filter((id) => !add.includes(id))));
  const existing = (await ProductFaqRule.find({}).lean<RuleRecord[]>()).find((rule) => squash(rule.word) === squash(input.word));
  if (!add.length && !hide.length) {
    if (existing) await ProductFaqRule.deleteOne({ _id: existing._id });
    return null;
  }
  const doc = existing
    ? await ProductFaqRule.findByIdAndUpdate(existing._id, { word: input.word, add, hide }, { new: true }).lean<RuleRecord>()
    : (await ProductFaqRule.create({ word: input.word, add, hide })).toObject();
  return doc ? serialize(doc as RuleRecord) : null;
}

export async function deleteProductFaqRule(id: string) {
  await connectDB();
  await ProductFaqRule.deleteOne({ _id: id });
}
