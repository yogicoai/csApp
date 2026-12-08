import { deleteModel, model, models, Schema } from "mongoose";
import { LIVE_CHAT_IMAGE_KEEP_DAYS, TRASH_DAYS } from "@/lib/liveChatOptions";

// 상담원이 실시간 상담에서 보낸 사진(파일 그대로) — 대화에는 "[사진] /api/live-chat-images/<token>" 으로 남는다.
//  token: 주소에 쓰는 추측할 수 없는 값(이 값을 아는 사람만 사진을 연다 — 고객 화면·톡톡 서버도 이 주소로 받는다)
//  보관: 보낸 날부터 LIVE_CHAT_IMAGE_KEEP_DAYS 일(TTL). 상담이 휴지통으로 가면 deletedAt 이 붙어 상담과 같이 지워진다.
const liveChatImageSchema = new Schema(
  {
    token: { type: String, required: true, unique: true },
    chatId: { type: Schema.Types.ObjectId, ref: "LiveChat", required: true, index: true },
    contentType: { type: String, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

liveChatImageSchema.index({ createdAt: 1 }, { expireAfterSeconds: LIVE_CHAT_IMAGE_KEEP_DAYS * 24 * 60 * 60 });
liveChatImageSchema.index({ deletedAt: 1 }, { expireAfterSeconds: TRASH_DAYS * 24 * 60 * 60 });

if (process.env.NODE_ENV !== "production" && models.LiveChatImage) deleteModel("LiveChatImage");

export const LiveChatImage = models.LiveChatImage || model("LiveChatImage", liveChatImageSchema);
