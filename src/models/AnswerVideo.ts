import { deleteModel, model, models, Schema } from "mongoose";

// FAQ·제품 맞춤 안내 답변에 넣은 영상 — 원본은 드롭박스 '셀프가이드 영상' 폴더, 답변 글에는 "영상: https://<서버>/api/answer-videos/<token>".
//  token: 주소에 쓰는 추측할 수 없는 값. 셀프가이드 고객 화면이 로그인 없이 이 주소로 영상을 연다.
//  status: pending(업로드 주소만 받음) → ready(드롭박스에 올라간 것을 확인함). 고객 화면은 ready 만 내준다.
//  path: 처음 올린 경로 / fileId: 드롭박스 파일 id("id:…") — CS 가 드롭박스에서 이름을 바꾸거나 옮겨도 이것으로 계속 재생한다.
//  link·linkExpiresAt: 드롭박스 임시 재생 주소(4시간) — 볼 때마다 드롭박스를 부르지 않게 잠깐 보관한다.
const answerVideoSchema = new Schema(
  {
    token: { type: String, required: true, unique: true },
    path: { type: String, required: true },
    fileId: { type: String, default: "" },
    name: { type: String, default: "" },
    size: { type: Number, default: 0 },
    status: { type: String, enum: ["pending", "ready"], default: "pending", index: true },
    link: { type: String, default: "" },
    linkExpiresAt: { type: Date, default: null },
  },
  { timestamps: true },
);

if (process.env.NODE_ENV !== "production" && models.AnswerVideo) deleteModel("AnswerVideo");

export const AnswerVideo = models.AnswerVideo || model("AnswerVideo", answerVideoSchema);
