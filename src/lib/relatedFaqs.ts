// 내 제품 맞춤 안내 — 구매한 제품 이름으로 '이 제품 관련 자주 묻는 질문'을 고른다(화면·서버 공용, DB 없음).
//  1) 제품 이름에서 낱말을 뽑는다(요기보·등급 같은 흔한 말은 뺀다). 붙어 있는 두 낱말('롤 맥스')도 하나로 본다.
//  2) FAQ 질문·낱말에 그 낱말이 들어간 글을 고른다. 가장 길게(구체적으로) 맞는 낱말의 글만 쓴다 —
//     '롤 맥스' 고객에게 '맥스' 글이 섞이지 않게.
//  3) '맥스'로 찾을 때 '롤 맥스'·'더블맥스'처럼 앞에 다른 제품 낱말이 붙은 글은 맞지 않는 것으로 본다.
//  4) CS 가 만든 규칙(낱말 → 추가·빼기)을 마지막에 적용한다. 규칙 낱말은 추천 표 낱말과 똑같이 맞춘다
//     (제품 이름 목록이 있으면 '맥스' 규칙은 맥스에만 — 롤 맥스·맥스 커버에는 안 붙음, '맥스 전체'는 모두).
import { type CatalogIndex, keywordMatches, squash } from "@/lib/productGrade";

export type RelatedFaqSource = { id: string; question: string; answer: string; category: string; keywords?: string[] };
export type RelatedFaqRule = { word: string; add: string[]; hide: string[] };
export type RelatedFaq = { id: string; question: string; answer: string; category: string; products: string[] };

export const RELATED_PER_PRODUCT = 3;
export const RELATED_TOTAL = 8;

// 제품을 가리키지 않는 흔한 말.
const STOP = new Set(
  [
    "요기보", "yogibo", "샐리필", "sallyfeel", "스탠다드", "standard", "프리미엄", "premium", "플러스", "plus", "프로", "pro",
    "세트", "단품", "신제품", "한정", "한정판", "에디션", "색상", "컬러", "사이즈", "기본", "정품", "리뉴얼", "new",
    "택1", "선택", "증정", "사은품", "특가", "할인", "무료", "배송", "본품", "제품", "상품",
  ].map((word) => word.toLowerCase()),
);

function tokens(name: string) {
  return name
    .replace(/\([^)]*\)|\[[^\]]*\]|【[^】]*】/g, " ")
    .split(/[^0-9A-Za-z가-힣]+/)
    .filter(Boolean);
}

function isWordToken(token: string) {
  return !STOP.has(token.toLowerCase()) && !/^\d+$/.test(token);
}

// 제품 이름에서 찾을 낱말 — 띄어 쓴 조각 배열로(['롤','맥스'] 는 '롤 맥스'). 긴 것부터.
export function productWords(name: string): string[][] {
  const parts = tokens(name);
  // 한 글자 낱말(팟)은 두 글자 이상 낱말이 없을 때만 따로 찾는다('롤 맥스' 의 '롤' 은 따로 찾지 않는다).
  const single = !parts.some((part) => isWordToken(part) && part.length >= 2);
  const words: string[][] = [];
  for (let i = 0; i < parts.length; i += 1) {
    if (!isWordToken(parts[i])) continue;
    if (parts[i].length >= 2 || (single && /^[가-힣]$/.test(parts[i]))) words.push([parts[i]]);
    if (i + 1 < parts.length && isWordToken(parts[i + 1])) words.push([parts[i], parts[i + 1]]);
  }
  const seen = new Set<string>();
  return words
    .filter((word) => {
      const key = squash(word.join(""));
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => squash(b.join("")).length - squash(a.join("")).length);
}

function escape(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// 글에 낱말이 '그 제품'으로 들어 있는지 — 앞에 다른 제품 낱말이 붙어 있으면(롤 맥스·더블맥스) 아니다.
export function textHasWord(text: string, word: string[]) {
  const re = new RegExp(word.map(escape).join("\\s*"), "gi");
  for (let match = re.exec(text); match; match = re.exec(text)) {
    const before = text.slice(0, match.index);
    const glued = /[0-9A-Za-z가-힣]$/.test(before) ? (/([0-9A-Za-z가-힣]+)$/.exec(before)?.[1] ?? "") : "";
    if (glued && isWordToken(glued)) continue; // 더블맥스
    const prev = /([0-9A-Za-z가-힣]+)[^0-9A-Za-z가-힣\n]*$/.exec(before)?.[1] ?? "";
    const separated = !glued && prev && /[ \t]$/.test(before) && !/[^\s]\s*[(\[/·,]\s*$/.test(before);
    if (separated && isWordToken(prev) && prev.length <= 6 && !/[요다죠까]$/.test(prev)) continue; // 롤 맥스
    // 한 글자 낱말(팟)은 뒤에 다른 글자가 붙으면(팟캐스트) 아니다 — 조사는 괜찮다.
    const after = text.slice(match.index + match[0].length);
    if (word.join("").length === 1 && /^[가-힣]/.test(after) && !/^[은는이가을를의와과도로에](?![가-힣])/.test(after)) continue;
    return true;
  }
  return false;
}

function faqText(faq: RelatedFaqSource) {
  return `${faq.question}\n${(faq.keywords ?? []).join(", ")}`;
}

// 제품 하나에 맞는 FAQ id — 가장 구체적인 낱말로 찾은 것만.
//  같은 낱말로 찾은 글 중에서는 제품 이름의 다른 낱말까지 더 많이 맞는 글을 앞에 두고,
//  더 많이 맞는 글이 있으면 덜 맞는 글은 뺀다('카터필러 롤 맥스' 에 '카터필러 롤 미디' 가 섞이지 않게).
export function autoFaqIds(name: string, faqs: RelatedFaqSource[], limit = RELATED_PER_PRODUCT) {
  const words = productWords(name);
  const score = (text: string) => words.reduce((sum, word) => sum + (squash(text).includes(squash(word.join(""))) ? squash(word.join("")).length : 0), 0);
  for (const word of words) {
    const inQuestion = faqs.filter((faq) => textHasWord(faq.question, word));
    const inKeywords = faqs.filter((faq) => !inQuestion.includes(faq) && textHasWord(faqText(faq), word));
    if (!inQuestion.length && !inKeywords.length) continue;
    const ranked = [...inQuestion, ...inKeywords].map((faq, order) => ({ faq, order, score: score(faq.question) }));
    const best = Math.max(...ranked.map((item) => item.score));
    const kept = ranked.filter((item) => item.score === best || best <= squash(word.join("")).length);
    kept.sort((a, b) => b.score - a.score || a.order - b.order);
    return { word: word.join(" "), ids: kept.slice(0, limit).map((item) => item.faq.id) };
  }
  return { word: "", ids: [] as string[] };
}

export function rulesFor(name: string, rules: RelatedFaqRule[], catalog: CatalogIndex | null = null) {
  return rules.filter((rule) => keywordMatches(rule.word, name, catalog));
}

// 제품 하나 — 자동으로 고른 글 + CS 규칙(추가는 앞에, 빼기는 지움).
export function faqIdsForProduct(name: string, faqs: RelatedFaqSource[], rules: RelatedFaqRule[], catalog: CatalogIndex | null = null) {
  const matched = rulesFor(name, rules, catalog);
  const hide = new Set(matched.flatMap((rule) => rule.hide));
  const add = matched.flatMap((rule) => rule.add);
  const auto = autoFaqIds(name, faqs, RELATED_PER_PRODUCT + hide.size).ids.filter((id) => !hide.has(id));
  return Array.from(new Set([...add, ...auto.slice(0, RELATED_PER_PRODUCT)])).filter((id) => !hide.has(id));
}

export function relatedFaqsFor(
  productNames: string[],
  faqs: RelatedFaqSource[],
  rules: RelatedFaqRule[],
  total = RELATED_TOTAL,
  catalog: CatalogIndex | null = null,
): RelatedFaq[] {
  const byId = new Map(faqs.map((faq) => [faq.id, faq]));
  const picked = new Map<string, RelatedFaq>();
  for (const name of Array.from(new Set(productNames))) {
    for (const id of faqIdsForProduct(name, faqs, rules, catalog)) {
      const faq = byId.get(id);
      if (!faq) continue;
      const existing = picked.get(id);
      if (existing) {
        if (!existing.products.includes(name)) existing.products.push(name);
        continue;
      }
      if (picked.size >= total) continue;
      picked.set(id, { id: faq.id, question: faq.question, answer: faq.answer, category: faq.category, products: [name] });
    }
  }
  return Array.from(picked.values());
}
