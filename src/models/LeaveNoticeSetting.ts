import { deleteModel, model, models, Schema } from "mongoose";

// 홈페이지 휴무 팝업 문구 — 하나만 둔다(_id "default"). 비어 있는 값은 lib/leaveNotice 의 기본 문구를 쓴다.
// (예전 문서에 남은 leadDays 는 쓰지 않는다 — 팝업은 휴무 첫날부터만 뜬다.)
const leaveNoticeSettingSchema = new Schema(
  {
    _id: { type: String, default: "default" },
    title: { type: String },
    body: { type: String },
    resumePrefix: { type: String },
    notes: [{ _id: false, text: { type: String }, highlight: { type: Boolean } }],
    qrUrl: { type: String },
  },
  { timestamps: true },
);

if (process.env.NODE_ENV !== "production" && models.LeaveNoticeSetting) deleteModel("LeaveNoticeSetting");
export const LeaveNoticeSetting = models.LeaveNoticeSetting || model("LeaveNoticeSetting", leaveNoticeSettingSchema);
