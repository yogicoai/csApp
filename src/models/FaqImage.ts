import { deleteModel, model, models, Schema } from "mongoose";

// FAQ·고객 사례 답변에 넣은 사진(파일 그대로) — 답변 글에는 "사진: https://<서버>/api/faq-images/<token>" 으로 남는다.
//  token: 주소에 쓰는 추측할 수 없는 값. 셀프가이드 고객 화면이 로그인 없이 이 주소로 사진을 연다.
//  보관 기간 없음 — 지난 수정 기록(FaqRevision)이나 다른 답변에 같은 주소가 남아 있을 수 있어 자동으로 지우지 않는다.
const faqImageSchema = new Schema(
  {
    token: { type: String, required: true, unique: true },
    name: { type: String, default: "" }, // 보관함에서 찾을 이름(고객에게는 안 보임)
    contentType: { type: String, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true },
  },
  { timestamps: true },
);

if (process.env.NODE_ENV !== "production" && models.FaqImage) deleteModel("FaqImage");

export const FaqImage = models.FaqImage || model("FaqImage", faqImageSchema);
