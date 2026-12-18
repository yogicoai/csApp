import { deleteModel, model, models, Schema } from "mongoose";

// CS 연차·반차일 — 상담사가 1명이라 휴가로 지정한 시간에는 실시간 대화를 닫고 운영시간 외처럼 '문의 접수'로만 받는다.
//   full: 연차(종일) / am: 오전반차(14:00부터 상담) / pm: 오후반차(13:00까지 상담)
// 어드민 '연차 관리' 달력에서 지정·해제한다.
const liveChatClosureSchema = new Schema(
  {
    date: { type: String, required: true, unique: true }, // YYYY-MM-DD (KST)
    type: { type: String, enum: ["full", "am", "pm"], default: "full" },
    // 홈페이지 휴무 팝업(lib/leaveNotice)은 휴무를 지정하면 그 기간에 자동으로 뜬다 — 예전 popup(켜기·끄기) 칸은 더 이상 쓰지 않는다.
    // 팝업 방식(브랜드별) — 비어 있으면 그 브랜드 기본 안내(자동 문구), 있으면 CS 가 직접 올린 이미지(FaqImage 토큰, /api/faq-images/<토큰>).
    //  휴무 기간 단위로 바꾼다(기간 안 날짜 모두 같은 값을 넣고, 하루라도 있으면 그 이미지).
    noticeImage: { type: String, default: "" }, // 요기보 홈페이지
    sallyfeelImage: { type: String, default: "" }, // 샐리필 홈페이지
  },
  { timestamps: true },
);

if (process.env.NODE_ENV !== "production" && models.LiveChatClosure) deleteModel("LiveChatClosure");
export const LiveChatClosure = models.LiveChatClosure || model("LiveChatClosure", liveChatClosureSchema);
