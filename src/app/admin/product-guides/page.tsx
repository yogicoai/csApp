import { AdminProductFaqRules } from "@/components/AdminProductFaqRules";
import { AdminProductGuideManager } from "@/components/AdminProductGuideManager";
import { isAuthed } from "@/lib/adminAuth";
import { activeDiscontinued } from "@/lib/discontinued";
import { loadProductCatalog } from "@/lib/productCatalogServer";
import { listProductGuides } from "@/lib/productGuides";
import { listProductFaqRules } from "@/lib/relatedFaqsServer";
import { getPublishedFaqs } from "@/lib/repositories/faqRepository";

export const dynamic = "force-dynamic";

// 내 제품 맞춤 안내 — 셀프가이드에서 고객이 이름+번호로 구매 제품을 찾으면 보이는 '제품·등급별 추천 표'와
// 그 아래 '구매하신 제품 관련 자주 묻는 질문'(자동 + CS 추가·빼기).
export default async function AdminProductGuidesPage() {
  if (!(await isAuthed())) return null; // 로그인 전에는 내용을 응답에 싣지 않는다(layout 참고).
  // 제품 이름 목록(판매 기록 품목명) — 낱말 골라 넣기·미리 보기용. 못 읽으면 [] 라 직접 입력만 된다.
  const [guides, faqs, rules, catalog] = await Promise.all([listProductGuides(), getPublishedFaqs(), listProductFaqRules(), loadProductCatalog()]);
  return (
    <main className="admin-shell">
      <section className="admin-header">
        <div>
          <p className="eyebrow">CS Center</p>
          <h1>제품 맞춤 안내</h1>
          <p className="admin-header-desc">
            고객이 셀프가이드에서 주문자 이름과 휴대폰 번호로 최근 3년 구매 제품을 찾으면, 낱말·등급·구매 후 기간이 맞는 안내와 그 제품 관련 FAQ 를 보여 줍니다.
          </p>
        </div>
      </section>
      <AdminProductGuideManager initialGuides={guides} discontinued={activeDiscontinued()} catalog={catalog} />
      <AdminProductFaqRules
        faqs={faqs.map((faq) => ({ id: faq.id, question: faq.question, answer: "", category: faq.category, keywords: faq.keywords ?? [] }))}
        initialRules={rules}
        catalog={catalog}
      />
    </main>
  );
}
