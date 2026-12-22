"use client";

import { AlertCircle, BadgeCheck, ChevronDown, HelpCircle, Loader2, PackageSearch, ShieldCheck } from "lucide-react";
import { type FormEvent, useState } from "react";
import { RichAnswer } from "@/components/RichAnswer";

type Product = { name: string; option: string; grade: string; channel: string; month: string; certified?: boolean };
type Guide = { id: string; title: string; answer: string; products: string[] };
type RelatedFaq = { id: string; question: string; answer: string; category: string; products: string[] };

// 셀프가이드 '내 제품 맞춤 안내' — 주문할 때 적은 이름 + 휴대폰 번호로 최근 3년 구매 제품을 찾고,
// CS 가 만든 추천 표에서 그 제품에 맞는 충전재·커버·관리 안내를 보여 주고,
// 아래에 그 제품 관련 자주 묻는 질문(제품 이름으로 자동 + CS 가 추가·빼기)을 펼쳐 볼 수 있게 보여 준다.
export function MyProductGuide({ channel = "ownmall", onFaqOpen }: { channel?: string; onFaqOpen?: (faqId: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ products: Product[]; guides: Guide[]; faqs?: RelatedFaq[]; unavailable?: string[] } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/purchase-lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, channel }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "조회하지 못했어요. 잠시 뒤 다시 해 주세요.");
      setResult(body);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "조회하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  const ready = name.trim().length >= 2 && phone.replace(/\D/g, "").length >= 10;

  return (
    <div className="my-product">
      <button className="my-product-toggle" type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <PackageSearch size={20} aria-hidden="true" />
        <span>
          <b>내 제품 맞춤 안내</b>
          <small>구매한 제품에 맞는 충전재·커버·관리 방법을 알려 드려요</small>
        </span>
        <ChevronDown size={18} className={open ? "my-product-chevron open" : "my-product-chevron"} aria-hidden="true" />
      </button>

      {open && (
        <div className="my-product-body">
          <form className="my-product-form" onSubmit={submit}>
            <label>
              <span>주문자 이름</span>
              <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={30} placeholder="홍길동" />
            </label>
            <label>
              <span>휴대폰 번호</span>
              <input
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                autoComplete="tel"
                inputMode="tel"
                maxLength={20}
                placeholder="010-1234-5678"
              />
            </label>
            <button type="submit" disabled={!ready || busy}>
              {busy ? (
                <>
                  <Loader2 size={16} className="spin-icon" /> 구매 내역 찾는 중…
                </>
              ) : (
                "내 제품 찾기"
              )}
            </button>
            <p className="my-product-note">
              <ShieldCheck size={13} aria-hidden="true" />
              <span>
                주문·구매할 때 남긴 이름과 번호가 둘 다 맞아야 보여요. 최근 3년 안에 자사몰·스마트스토어·백화점 매장 등에서 산 제품이 대상이고,
                입력한 이름·번호는 조회에만 써요.
              </span>
            </p>
          </form>

          {error && (
            <p className="my-product-error" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              {error}
            </p>
          )}

          {result && (
            <div className="my-product-result">
              <h3>구매하신 제품</h3>
              <ul className="my-product-list">
                {result.products.map((product) => (
                  <li key={`${product.name}|${product.option}`}>
                    <b>
                      {product.name}
                      {product.grade && <em className="my-product-grade">{product.grade}</em>}
                      {product.certified && (
                        <em className="my-product-cert">
                          <BadgeCheck size={12} aria-hidden="true" />
                          정품 인증
                        </em>
                      )}
                    </b>
                    {product.option && <span>{product.option}</span>}
                    <small>
                      {product.channel}
                      {product.month && ` · ${product.month.replace("-", "년 ")}월 구매`}
                    </small>
                  </li>
                ))}
              </ul>
              {!!result.unavailable?.length && (
                <p className="my-product-partial">
                  <AlertCircle size={13} aria-hidden="true" />
                  {result.unavailable.join("·")} 주문은 지금 불러오지 못했어요. 빠진 제품이 있으면 잠시 뒤 다시 찾아 주세요.
                </p>
              )}

              {result.guides.map((guide) => (
                <section className="my-product-guide" key={guide.id}>
                  <h3>{guide.title}</h3>
                  <p className="my-product-for">{guide.products.join(", ")}</p>
                  <RichAnswer text={guide.answer} />
                </section>
              ))}

              {!!result.faqs?.length && (
                <section className="my-product-faqs">
                  <h3>
                    <HelpCircle size={16} aria-hidden="true" />
                    구매하신 제품 관련 자주 묻는 질문
                  </h3>
                  {result.faqs.map((faq) => (
                    <details
                      key={faq.id}
                      className="my-product-faq"
                      onToggle={(event) => {
                        if ((event.currentTarget as HTMLDetailsElement).open) onFaqOpen?.(faq.id);
                      }}
                    >
                      <summary>
                        <span>{faq.question}</span>
                        <small>{faq.products.join(", ")}</small>
                      </summary>
                      <div className="my-product-faq-answer">
                        <RichAnswer text={faq.answer} />
                      </div>
                    </details>
                  ))}
                </section>
              )}

              {!result.guides.length && !result.faqs?.length && (
                <p className="my-product-empty">
                  이 제품에 맞는 안내를 아직 준비 중이에요. 아래 문의 종류에서 찾거나 상담으로 문의해 주세요.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
