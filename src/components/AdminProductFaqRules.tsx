"use client";

import { AlertTriangle, HelpCircle, Loader2, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { keywordModeText } from "@/components/ProductKeywordPicker";
import { catalogIndex, previewKeyword, productLabelsIn } from "@/lib/productCatalog";
import { autoFaqIds, RELATED_PER_PRODUCT, type RelatedFaqRule, rulesFor } from "@/lib/relatedFaqs";
import { keywordMatches, squash } from "@/lib/productGrade";

export type AdminFaqOption = { id: string; question: string; answer: string; category: string; keywords: string[] };
type Rule = RelatedFaqRule & { id: string };
const NO_CATALOG: string[] = [];
const CATALOG_LIST_ID = "product-faq-catalog-names";

// 관리자 — '구매하신 제품 관련 자주 묻는 질문'.
// 제품 이름을 넣으면 자동으로 고른 FAQ 를 보여 주고, [빼기]·[추가]로 CS 규칙(낱말 → 추가·빼기)을 바로 저장한다.
//  catalog: 판매 기록 제품 이름 — 입력 칸 자동 완성, 규칙 낱말 기본값(그 제품 이름), 규칙이 붙는 제품 미리 보기에 쓴다.
export function AdminProductFaqRules({ faqs, initialRules, catalog = NO_CATALOG }: { faqs: AdminFaqOption[]; initialRules: Rule[]; catalog?: string[] }) {
  const [rules, setRules] = useState<Rule[]>(initialRules);
  const [product, setProduct] = useState("");
  const [wordInput, setWordInput] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const index = useMemo(() => catalogIndex(catalog), [catalog]);
  const byId = useMemo(() => new Map(faqs.map((faq) => [faq.id, faq])), [faqs]);
  const auto = useMemo(() => (product.trim() ? autoFaqIds(product, faqs, RELATED_PER_PRODUCT + 5) : { word: "", ids: [] }), [product, faqs]);
  // 규칙을 붙일 낱말 — 직접 고치지 않았으면 그 제품 이름(판매 기록 목록에서 읽음), 없으면 자동으로 찾은 낱말.
  const named = index && product.trim() ? (productLabelsIn(product, index)[0] ?? "") : "";
  const word = (wordInput || named || auto.word || product).trim();
  const current = rules.find((rule) => squash(rule.word) === squash(word));
  const applied = product.trim() ? rulesFor(product, rules, index) : [];
  const wordPreview = index && word ? previewKeyword(word, index) : null;
  const wordMissesProduct = Boolean(product.trim() && word && !keywordMatches(word, product, index));
  const hidden = new Set(applied.flatMap((rule) => rule.hide));
  const added = applied.flatMap((rule) => rule.add);
  const autoShown = auto.ids.filter((id) => !hidden.has(id) && !added.includes(id)).slice(0, RELATED_PER_PRODUCT);
  const autoHidden = auto.ids.filter((id) => hidden.has(id));

  const results = useMemo(() => {
    const q = squash(search);
    if (q.length < 2) return [];
    return faqs.filter((faq) => squash(`${faq.question} ${faq.keywords.join(" ")}`).includes(q)).slice(0, 8);
  }, [search, faqs]);

  async function saveRule(next: { add: string[]; hide: string[] }, done: string) {
    if (!word) {
      setMessage("먼저 제품 이름을 넣어 주세요.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/product-faqs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word, add: next.add, hide: next.hide }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "저장하지 못했어요.");
      setRules(body.rules);
      setMessage(done);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "저장하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  const base = { add: current?.add ?? [], hide: current?.hide ?? [] };
  const addFaq = (id: string) => saveRule({ add: [...base.add.filter((x) => x !== id), id], hide: base.hide.filter((x) => x !== id) }, `‘${word}’ 제품에 추가했어요.`);
  const hideFaq = (id: string) => saveRule({ add: base.add.filter((x) => x !== id), hide: [...base.hide.filter((x) => x !== id), id] }, `‘${word}’ 제품에서 뺐어요.`);
  const restoreFaq = (id: string) => saveRule({ add: base.add, hide: base.hide.filter((x) => x !== id) }, "다시 보이게 했어요.");
  const removeAdded = (id: string) => saveRule({ add: base.add.filter((x) => x !== id), hide: base.hide }, "추가를 취소했어요.");

  async function deleteRule(rule: Rule) {
    if (!window.confirm(`‘${rule.word}’ 규칙을 지울까요? 자동으로 고른 FAQ 만 보이게 돼요.`)) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/product-faqs/${rule.id}`, { method: "DELETE" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "지우지 못했어요.");
      setRules(body.rules);
      setMessage("규칙을 지웠어요.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "지우지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  const ruleOf = (id: string) => applied.find((rule) => rule.add.includes(id) || rule.hide.includes(id));
  const line = (id: string) => {
    const faq = byId.get(id);
    return faq ? (
      <>
        {faq.question}
        <small>{faq.category}</small>
      </>
    ) : (
      <>
        지금은 공개되지 않은 FAQ
        <small>삭제·숨김된 글이라 고객에게 보이지 않아요</small>
      </>
    );
  };

  return (
    <section className="admin-panel product-faq-panel" aria-label="구매 제품 관련 FAQ">
      <div className="panel-title">
        <HelpCircle size={20} />
        <h2>구매하신 제품 관련 자주 묻는 질문</h2>
      </div>
      <p className="form-help">
        고객이 구매 제품을 찾으면, 맞춤 안내 아래에 그 제품 이름이 들어간 FAQ 를 제품마다 {RELATED_PER_PRODUCT}개까지(전체 8개) 자동으로 보여 줘요. 맞지
        않는 글은 [빼기], 더 보여 줄 글은 [추가]를 누르면 바로 저장돼요. 고객 화면에는 저장하고 1분 안에 반영돼요.
      </p>

      <div className="product-faq-try">
        <label>
          제품 이름으로 확인
          <input
            value={product}
            maxLength={80}
            list={index ? CATALOG_LIST_ID : undefined}
            onChange={(event) => {
              setProduct(event.target.value);
              setWordInput("");
              setMessage("");
            }}
            placeholder="예: 요기보 롤 맥스 프리미엄"
          />
        </label>
        <label>
          규칙을 붙일 낱말
          <input
            value={wordInput || named || auto.word || ""}
            maxLength={40}
            list={index ? CATALOG_LIST_ID : undefined}
            onChange={(event) => setWordInput(event.target.value)}
            placeholder="예: 롤 맥스"
          />
        </label>
      </div>
      {index && (
        <datalist id={CATALOG_LIST_ID}>
          {index.labels.map((label) => (
            <option key={label} value={label} />
          ))}
        </datalist>
      )}
      {product.trim() &&
        (wordPreview ? (
          <div className="product-faq-word">
            <p className={wordPreview.mode === "none" ? "form-help is-warning" : "form-help"}>
              &lsquo;{word}&rsquo; 규칙 — {keywordModeText(wordPreview)}
              {wordPreview.mode !== "none" &&
                `: ${wordPreview.matched.slice(0, 8).join(", ")}${wordPreview.matched.length > 8 ? ` 외 ${wordPreview.matched.length - 8}개` : ""}`}
            </p>
            {wordPreview.similar.length > 0 && (
              <p className="form-help">
                빠지는 비슷한 제품: {wordPreview.similar.slice(0, 8).join(", ")}
                {wordPreview.similar.length > 8 && ` 외 ${wordPreview.similar.length - 8}개`}{" "}
                <button type="button" className="product-chip all" onClick={() => setWordInput(`${wordPreview.word} 전체`)}>
                  ‘{wordPreview.word}’ 들어간 제품 전체로
                </button>
              </p>
            )}
          </div>
        ) : (
          <p className="form-help">
            상품명에 &lsquo;{word}&rsquo;가 들어간 제품 모두에 적용돼요. 더 좁히려면 낱말을 길게(예: &lsquo;롤 맥스&rsquo;), 넓히려면 짧게 고쳐 주세요.
          </p>
        ))}
      {wordMissesProduct && (
        <p className="form-help is-warning">
          <AlertTriangle size={12} aria-hidden="true" /> &lsquo;{word}&rsquo; 규칙은 지금 확인 중인 &lsquo;{product.trim()}&rsquo;에는 붙지 않아요. 규칙을 저장해도
          아래 목록에는 반영되지 않아요.
        </p>
      )}

      {product.trim() && (
        <>
          <ul className="product-faq-list">
            {added.map((id) => (
              <li key={`add-${id}`}>
                <span>
                  <em className="product-faq-tag add">추가함 · {ruleOf(id)?.word}</em>
                  {line(id)}
                </span>
                <button type="button" disabled={busy || squash(ruleOf(id)?.word ?? "") !== squash(word)} onClick={() => removeAdded(id)}>
                  <X size={14} /> 추가 취소
                </button>
              </li>
            ))}
            {autoShown.map((id) => (
              <li key={`auto-${id}`}>
                <span>
                  <em className="product-faq-tag">자동</em>
                  {line(id)}
                </span>
                <button type="button" disabled={busy} onClick={() => hideFaq(id)}>
                  <X size={14} /> 빼기
                </button>
              </li>
            ))}
            {autoHidden.map((id) => (
              <li key={`hide-${id}`} className="is-hidden">
                <span>
                  <em className="product-faq-tag hide">뺌 · {ruleOf(id)?.word}</em>
                  {line(id)}
                </span>
                <button type="button" disabled={busy || squash(ruleOf(id)?.word ?? "") !== squash(word)} onClick={() => restoreFaq(id)}>
                  <RotateCcw size={14} /> 되살리기
                </button>
              </li>
            ))}
            {!added.length && !autoShown.length && <li>이 제품 이름으로 자동으로 찾은 FAQ 가 없어요. 아래에서 검색해 추가해 주세요.</li>}
          </ul>

          <div className="product-faq-search">
            <label className="search-field">
              <Search size={16} />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="추가할 FAQ 검색 (질문·낱말, 2글자 이상)" />
            </label>
            {!!results.length && (
              <ul className="product-faq-list">
                {results.map((faq) => (
                  <li key={`search-${faq.id}`}>
                    <span>
                      {faq.question}
                      <small>{faq.category}</small>
                    </span>
                    <button type="button" disabled={busy || added.includes(faq.id)} onClick={() => addFaq(faq.id)}>
                      <Plus size={14} /> {added.includes(faq.id) ? "추가됨" : "추가"}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}

      {message && (
        <p className="form-message" role="status">
          {busy && <Loader2 size={14} className="spin-icon" />} {message}
        </p>
      )}

      <div className="product-faq-rules">
        <h3>저장된 규칙 {rules.length}개</h3>
        {rules.length ? (
          <ul className="product-faq-list">
            {rules.map((rule) => (
              <li key={rule.id}>
                <span>
                  &lsquo;{rule.word}&rsquo;
                  <small>
                    추가 {rule.add.length}개 · 빼기 {rule.hide.length}개
                  </small>
                </span>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    setProduct(rule.word);
                    setWordInput(rule.word);
                    setMessage("");
                  }}
                >
                  보기
                </button>
                <button type="button" disabled={busy} onClick={() => deleteRule(rule)}>
                  <Trash2 size={14} /> 지우기
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="form-help">아직 없어요. 지금은 모든 제품에 자동으로 고른 FAQ 만 보여요.</p>
        )}
      </div>
    </section>
  );
}
