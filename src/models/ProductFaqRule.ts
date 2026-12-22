import { deleteModel, model, models, Schema } from "mongoose";

// 내 제품 맞춤 안내 — '이 제품 관련 자주 묻는 질문' CS 규칙 한 줄.
//  word: 구매한 상품명에 이 낱말이 들어 있으면 적용(띄어쓰기·대소문자 무시).
//  add: 자동으로 고른 글 앞에 더 보여 줄 FAQ id. hide: 자동으로 골랐어도 보이지 않게 할 FAQ id.
const productFaqRuleSchema = new Schema(
  {
    word: { type: String, required: true, trim: true },
    add: { type: [String], default: [] },
    hide: { type: [String], default: [] },
  },
  { timestamps: true },
);

if (process.env.NODE_ENV !== "production" && models.ProductFaqRule) deleteModel("ProductFaqRule");

export const ProductFaqRule = models.ProductFaqRule || model("ProductFaqRule", productFaqRuleSchema);
