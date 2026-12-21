import { deleteModel, model, models, Schema } from "mongoose";

// 내 제품 맞춤 안내 — CS 가 채우는 '제품·등급별 추천 표' 한 줄.
//  keywords: 구매한 상품명·옵션에 이 낱말 중 하나라도 들어 있으면 이 안내를 보여 준다(띄어쓰기·대소문자 무시).
//  grade: 등급 조건 — "" 는 상관없음, "스탠다드"·"프리미엄"·"프리미엄 플러스" 는 상품명에서 읽은 등급이 같을 때만
//         (상품명에 등급이 없으면 스탠다드로 본다. 스퀴지보·메이트·커버 같은 제품은 등급이 없어 맞지 않는다).
//  minMonths·maxMonths: 구매 후 기간 조건 — 구매일부터 minMonths 개월 이상 지났고 maxMonths 개월이 안 됐을 때만(0 은 조건 없음).
//  answer: 고객에게 보일 안내 글. FAQ 답변처럼 '사진: 주소' 줄과 유튜브 주소를 쓸 수 있다.
const productGuideSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    keywords: { type: [String], default: [] },
    grade: { type: String, default: "" },
    minMonths: { type: Number, default: 0 },
    maxMonths: { type: Number, default: 0 },
    answer: { type: String, default: "" },
    order: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

if (process.env.NODE_ENV !== "production" && models.ProductGuide) deleteModel("ProductGuide");

export const ProductGuide = models.ProductGuide || model("ProductGuide", productGuideSchema);
