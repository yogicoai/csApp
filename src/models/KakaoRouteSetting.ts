import { deleteModel, model, models, Schema } from "mongoose";

// 카카오 상담톡 사용량과 홈페이지 카톡 버튼 연결(lib/kakaoRoute) — 하나만 둔다(_id "default").
//  mode·switchAt·talktalkUrl: 관리 화면 설정 / usage: 톡브릿지에서 마지막으로 읽은 사용량 / route: 지금 홈페이지 카톡 버튼이 가는 곳
//  events: 연결이 바뀐 기록(최근 30개)
const kakaoRouteSettingSchema = new Schema(
  {
    _id: { type: String, default: "default" },
    mode: { type: String, enum: ["auto", "kakao", "talktalk"], default: "auto" },
    switchAt: { type: Number },
    talktalkUrl: { type: String },
    usage: {
      _id: false,
      plan: String,
      included: Number,
      used: Number,
      remaining: Number,
      cycleStart: String,
      cycleEnd: String,
      fetchedAt: String,
    },
    usageError: { type: String, default: "" },
    checkedAt: { type: Date },
    route: { type: String, enum: ["kakao", "talktalk"], default: "kakao" },
    routeChangedAt: { type: Date },
    events: [{ _id: false, at: Date, route: String, reason: String, used: Number, included: Number }],
  },
  { timestamps: true },
);

if (process.env.NODE_ENV !== "production" && models.KakaoRouteSetting) deleteModel("KakaoRouteSetting");
export const KakaoRouteSetting = models.KakaoRouteSetting || model("KakaoRouteSetting", kakaoRouteSettingSchema);
