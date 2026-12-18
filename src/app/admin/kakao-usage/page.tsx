import { KakaoUsagePanel } from "@/components/KakaoUsagePanel";

// 카카오 상담톡(톡브릿지 Pro 100) 사용량과, 거의 다 쓰면 홈페이지 카톡 버튼을 네이버 톡톡으로 돌리는 설정.
export const dynamic = "force-dynamic";

export default function AdminKakaoUsagePage() {
  return (
    <main className="admin-shell sc-shell">
      <section className="admin-header">
        <div>
          <p className="eyebrow">CS Center</p>
          <h1>카카오 사용량</h1>
          <p className="admin-header-desc">
            카카오 상담톡은 결제 주기마다 정해진 건수만 받을 수 있어요. 거의 다 쓰면 홈페이지 카톡 버튼을 네이버 톡톡으로
            돌리고, 다시 충전되면 카카오로 돌아와요.
          </p>
        </div>
      </section>

      <KakaoUsagePanel />
    </main>
  );
}
