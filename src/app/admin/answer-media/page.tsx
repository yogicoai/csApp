import { AdminAnswerMedia } from "@/components/AdminAnswerMedia";
import { AnswerMediaHelp } from "@/components/AnswerMediaHelp";
import { isAuthed } from "@/lib/adminAuth";
import { listAnswerMedia } from "@/lib/answerMedia";

export const dynamic = "force-dynamic";

// 사진·영상 관리 — FAQ·응대 자산·제품 맞춤 안내 답변에 넣은 사진과 영상, 연차 관리 휴무 팝업에 올린 이미지를 모아 보고, 안 쓰는 것을 지운다.
export default async function AdminAnswerMediaPage() {
  if (!(await isAuthed())) return null; // 로그인 전에는 내용을 응답에 싣지 않는다(layout 참고).
  const media = await listAnswerMedia();
  return (
    <main className="admin-shell">
      <section className="admin-header">
        <div>
          <p className="eyebrow">CS Center</p>
          <h1>사진·영상 관리</h1>
          <p className="admin-header-desc">
            사진과 영상을 올려 두는 보관함입니다. FAQ·제품 맞춤 안내·휴무 팝업에서 [보관함에서 고르기]를 누르면 여기 있는 것을 가져다 쓸 수
            있어요.
          </p>
        </div>
        <AnswerMediaHelp />
      </section>
      <AdminAnswerMedia initial={media} />
    </main>
  );
}
