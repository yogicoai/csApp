"use client";

import { PackageSearch } from "lucide-react";
import { HelpPopup } from "@/components/HelpPopup";
import { GUIDE_GRADE_LABEL, periodLabel } from "@/lib/productGrade";
import { GUIDE_EXAMPLES, type GuideExample } from "@/lib/productGuideExamples";

export function ProductGuideHelp({ onUse }: { onUse: (example: GuideExample) => boolean }) {
  return (
    <HelpPopup
      title="제품 맞춤 안내 사용방법"
      buttonLabel="사용방법 · 예제 보기"
      tabs={[
        {
          label: "어디에 보이나요",
          body: () => (
            <>
              <p>
                여기서 등록한 안내는 <b>셀프가이드(챗봇) 첫 화면의 [내 제품 맞춤 안내]</b>에 보여요. 고객이 직접 조회했을 때만, 그 고객이 산
                제품에 맞는 안내만 나와요.
              </p>
              <ol>
                <li>고객이 셀프가이드 첫 화면에서 [내 제품 맞춤 안내]를 눌러요.</li>
                <li>주문자 이름과 휴대폰 번호를 넣고 [내 제품 찾기]를 눌러요.</li>
                <li>최근 3년 구매 제품이 나오고, 그 아래에 맞는 안내가 붙어요.</li>
              </ol>
              <div className="help-popup-shot" aria-label="고객 화면 예시">
                <small>고객 화면 예시</small>
                <div className="my-product-toggle as-sample">
                  <PackageSearch size={20} aria-hidden="true" />
                  <span>
                    <b>내 제품 맞춤 안내</b>
                    <small>구매한 제품에 맞는 충전재·커버·관리 방법을 알려 드려요</small>
                  </span>
                </div>
                <ul className="my-product-list">
                  <li>
                    <b>
                      요기보 맥스<em className="my-product-grade">스탠다드</em>
                    </b>
                    <small>자사몰 · 2024년 05월 구매</small>
                  </li>
                </ul>
                <section className="my-product-guide">
                  <h3>
                    맥스 스탠다드 — 리필비즈 보충 안내 <em className="help-popup-mark">① 제목</em>
                  </h3>
                  <p className="my-product-for">요기보 맥스</p>
                  <p>
                    구매하신 지 2년이 지나 충전재가 꺼졌을 수 있어요… <em className="help-popup-mark">② 안내 글 · 사진 · 영상</em>
                  </p>
                </section>
              </div>
              <p className="form-help">맞는 안내가 없으면 고객에게는 “이 제품에 맞는 안내를 아직 준비 중이에요”가 보여요.</p>
            </>
          ),
        },
        {
          label: "등록 방법",
          body: () => (
            <>
              <p>안내 하나는 “이런 제품을 산 고객에게 이 글을 보여 준다”는 뜻이에요. 왼쪽 칸을 위에서부터 채워 주세요.</p>
              <ol>
                <li>
                  <b>제목</b> — 고객에게 그대로 보여요.
                </li>
                <li>
                  <b>상품명에서 찾을 낱말</b> — 칸 아래 목록(판매 기록 제품 이름, 많이 팔린 순)에서 눌러 넣어요. 목록의 이름은 <b>그 제품에만</b>{" "}
                  맞아요 — ‘맥스’를 넣으면 롤 맥스·맥스 커버·줄라 맥스에는 안 보여요. 넣은 낱말마다 실제로 걸리는 제품과 이름이 비슷하지만 빠지는
                  제품이 바로 나오니, 같이 보일 제품은 눌러서 더 넣으세요. 이름이 들어간 제품 모두에 보이려면 ‘맥스 전체’처럼 넣어요.
                </li>
                <li>
                  <b>등급</b> — 고르면 그 등급에만 보여요. 스퀴지보·메이트·커버처럼 등급이 없는 제품은 ‘{GUIDE_GRADE_LABEL[""]}’으로 두세요.
                </li>
                <li>
                  <b>구매 후 기간</b> — ‘24개월 이상’, ‘12개월 미만’처럼 넣어요. 비우면 언제 샀든 보여요.
                </li>
                <li>
                  <b>안내 글</b> — [사진 넣기]·[동영상 넣기]로 사진과 영상도 넣을 수 있어요. 바로 아래 미리 보기로 모양을 확인해요.
                </li>
                <li>
                  <b>순서</b> — 한 제품에 안내가 여러 개면 숫자가 작은 것이 위에 보여요.
                </li>
                <li>
                  <b>고객 화면에 보이기</b> — 작성 중이면 꺼 두세요. 켜고 저장하면 바로 고객 화면에 나와요.
                </li>
              </ol>
              <p>
                저장한 뒤 오른쪽 <b>[상품명으로 미리 맞춰 보기]</b>에 실제 상품명을 넣어, 어떤 안내가 뜨는지 꼭 확인해 주세요.
              </p>
            </>
          ),
        },
        {
          label: "예제",
          body: (close) => (
            <>
              <p>
                내용은 지금 FAQ에 있는 안내를 바탕으로 썼어요. 비슷한 예제를 골라 채운 뒤 <b>○○</b>를 실제 상품 주소로 바꾸고, 내용이 맞는지 한 번
                읽어 주세요. 예제는 ‘고객 화면에 보이기’가 꺼진 채로 채워지고, 저장하기 전에는
                등록되지 않아요.
              </p>
              {GUIDE_EXAMPLES.map(({ when, form, shown, hidden, tip }, index) => (
                <article className="help-popup-example" key={form.title}>
                  <small>
                    예제 {index + 1} · {when}
                  </small>
                  <b>{form.title}</b>
                  <dl>
                    <dt>낱말</dt>
                    <dd>{form.keywords}</dd>
                    <dt>등급</dt>
                    <dd>{GUIDE_GRADE_LABEL[form.grade]}</dd>
                    <dt>기간</dt>
                    <dd>{periodLabel({ keywords: [], minMonths: Number(form.minMonths) || 0, maxMonths: Number(form.maxMonths) || 0 }) || "상관없음(비움)"}</dd>
                    <dt>보이는 고객</dt>
                    <dd>
                      {shown.map((text) => (
                        <span key={text}>{text}</span>
                      ))}
                    </dd>
                    <dt>안 보이는 고객</dt>
                    <dd>
                      {hidden.map((text) => (
                        <span key={text}>{text}</span>
                      ))}
                    </dd>
                  </dl>
                  <details open={index === 0}>
                    <summary>안내 글 보기</summary>
                    <p>{form.answer}</p>
                  </details>
                  <p className="help-popup-tip">{tip}</p>
                  <button type="button" onClick={() => onUse(form) && close()}>
                    이 예제로 채우기
                  </button>
                </article>
              ))}
            </>
          ),
        },
      ]}
    />
  );
}
