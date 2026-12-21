import { AdminProductGuideManager } from "@/components/AdminProductGuideManager";
import { isAuthed } from "@/lib/adminAuth";
import { listProductGuides } from "@/lib/productGuides";

export const dynamic = "force-dynamic";

// 내 제품 맞춤 안내 — 셀프가이드에서 고객이 이름+번호로 구매 제품을 찾으면 보이는 '제품·등급별 추천 표'.
export default async function AdminProductGuidesPage() {
  if (!(await isAuthed())) return null; // 로그인 전에는 내용을 응답에 싣지 않는다(layout 참고).
  const guides = await listProductGuides();
  return (
    <main className="admin-shell">
      <section className="admin-header">
        <div>
          <p className="eyebrow">CS Center</p>
          <h1>제품 맞춤 안내</h1>
          <p className="admin-header-desc">
            고객이 셀프가이드에서 주문자 이름과 휴대폰 번호로 최근 3년 구매 제품을 찾으면, 낱말·등급·구매 후 기간이 맞는 안내를 보여 줍니다.
          </p>
        </div>
      </section>
      <AdminProductGuideManager initialGuides={guides} />
    </main>
  );
}
