import { activeDiscontinued, cleanDiscontinuedFaq, DISCONTINUED, mentionsDiscontinued } from "@/lib/discontinued";

type Item = { id: string; question: string; answer: string; keywords?: string[]; status?: string; category: string };

function dateLabel(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

// 원문에서 판매 종료 낱말을 눈에 띄게 표시한다.
function Marked({ text }: { text: string }) {
  const re = new RegExp(`(${DISCONTINUED.map((item) => `(?:${item.pattern})`).join("|")})`, "gi");
  const parts = text.split(re);
  return (
    <>
      {parts.map((part, index) => (index % 2 === 1 ? <mark key={index}>{part}</mark> : part))}
    </>
  );
}

// FAQ 관리 — 판매 종료된 제품(프리미엄 플러스 등)이 들어간 글을 모아, 그날부터 고객에게 어떻게 보일지 미리 보여 준다.
// 원문은 바뀌지 않는다. 어색한 글은 CS 가 직접 고치면 된다(고치면 이 목록에서 빠진다).
export function DiscontinuedCheck({ faqs }: { faqs: Item[] }) {
  const items = DISCONTINUED;
  const hits = faqs.filter((faq) => faq.status === "published" && mentionsDiscontinued(`${faq.question}\n${faq.answer}\n${(faq.keywords ?? []).join(" ")}`, items));
  if (!hits.length) return null;
  const started = activeDiscontinued().length > 0;
  const names = items.map((item) => `‘${item.label}’`).join(", ");
  const from = dateLabel(items[0].from);
  const hidden = hits.filter((faq) => !cleanDiscontinuedFaq(faq, items)).length;

  return (
    <details className="discontinued-check">
      <summary>
        판매 종료 점검 — {names}이(가) 들어간 FAQ {hits.length}개 {started ? "(지금 고객에게서 지워져 있어요)" : `(${from}부터 고객에게서 지워져요)`}
      </summary>
      <p>
        {from}부터 고객 셀프가이드·AI 답변·상담 도우미(톡톡·카카오 상담 포함)에서 {names}이(가) 자동으로 빠져요. 원문은 그대로라 언제든 되돌릴 수 있어요.
        나열(&lsquo;스탠다드 / 프리미엄 / 프리미엄 플러스&rsquo;)에서는 그 낱말만, 그 제품만 다룬 줄·단락은 통째로 빼고, 질문 자체가 그 제품 이야기면 글을
        숨겨요({hidden}개). 아래 &lsquo;고객에게 보일 글&rsquo;이 어색하면 FAQ 를 직접 고쳐 주세요 — 글에서 그 이름을 지우면 이 목록에서 빠져요.
      </p>
      {hits.map((faq) => {
        const cleaned = cleanDiscontinuedFaq(faq, items);
        return (
          <div className="discontinued-item" key={faq.id}>
            <h4>
              {faq.category} · <Marked text={faq.question} />
              {cleaned ? <span className="state edit">줄 일부만 빠짐</span> : <span className="state hide">글 전체 숨김</span>}
            </h4>
            <div className="discontinued-diff">
              <div>
                <b>지금 원문</b>
                <pre>
                  <Marked text={faq.answer} />
                </pre>
              </div>
              <div>
                <b>{from}부터 고객에게 보일 글</b>
                <pre>{cleaned ? `${cleaned.question !== faq.question ? `[질문] ${cleaned.question}\n\n` : ""}${cleaned.answer}` : "(고객에게 보이지 않아요)"}</pre>
              </div>
            </div>
          </div>
        );
      })}
    </details>
  );
}
