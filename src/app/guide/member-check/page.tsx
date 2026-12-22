import type { Metadata } from "next";
import { MemberCheck } from "@/components/MemberCheck";

// 회원 확인 점검 — 홈페이지 주소 끝에 ?botcheck=1 을 붙이면 chatbot.js 가 이 화면을 연다(/guide/* 라 홈페이지 iframe 에 뜰 수 있음).
export const metadata: Metadata = {
  title: "회원 확인 점검",
  robots: { index: false, follow: false },
};

export default function MemberCheckPage() {
  return <MemberCheck />;
}
