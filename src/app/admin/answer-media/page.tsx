import { AdminAnswerMedia } from "@/components/AdminAnswerMedia";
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
            답변에 넣은 사진과 영상, 연차 관리에서 휴무 팝업으로 올린 이미지를 모아 어디서 쓰는지 보여 줍니다. 영상 원본은 드롭박스
            ‘고객지원/셀프가이드 영상’ 폴더에 있어요. 쓰는 답변이 있거나 아직 끝나지 않은 휴무의 팝업 이미지는 지울 수 없어요.
          </p>
        </div>
      </section>
      <AdminAnswerMedia initial={media} />
    </main>
  );
}
