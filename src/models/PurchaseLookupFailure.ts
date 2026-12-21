import { deleteModel, model, models, Schema } from "mongoose";

// 내 제품 찾기 — 이름·번호가 맞지 않은 시도. 같은 IP·같은 번호로 많이 틀리면 잠시 막는다.
//  key: "ip:<IP>" 또는 "phone:<번호 해시>" — 번호 원문은 남기지 않는다. 1시간 뒤 자동 삭제.
const failureSchema = new Schema({
  key: { type: String, required: true, index: true },
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 },
});

if (process.env.NODE_ENV !== "production" && models.PurchaseLookupFailure) deleteModel("PurchaseLookupFailure");

export const PurchaseLookupFailure = models.PurchaseLookupFailure || model("PurchaseLookupFailure", failureSchema);
