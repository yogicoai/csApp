// 제품 이름 목록 — 판매 기록(이카운트 erp_sales) 품목명에서 등급·괄호를 뺀 기본 이름(예: "맥스 프리미엄(EPP) / MAX PREMIUM" → "맥스").
// 관리 화면에서 낱말을 골라 넣고, 그 낱말에 실제로 걸리는 제품을 미리 보여 주는 데 쓴다(화면·서버 공용, DB 없음 — 읽기는 productCatalogServer.ts).
import { ALL_SUFFIX, type CatalogIndex, keywordMatches, nameKey, nameParts, squash, textProducts, writtenGrade } from "@/lib/productGrade";

// 제품이 아닌 줄 — 쇼핑백·배송비·포장·할인, 그리고 판매 기록의 정산 줄
// (세일·교환 차액, 매장 계산 실수, 월 합계 'YYYY/MM 계'·총합계, 수선비, 회원가입, 감가상각비).
const NON_PRODUCT =
  /부직포백|종이백|타포린백|쇼핑백|delivery\s*charge|배송비|선물\s*포장|box\s*package|박스\s*패키지|기타\s*비용|^\s*할인\s*$|^\s*\(부\)|차액|계산\s*실수|합계|^\s*\d{4}\s*\/\s*\d{1,2}\s*계\s*$|수선비|^\s*회원\s*가입\s*$|감가\s*상각/i;
export function isNonProduct(name: string) {
  return NON_PRODUCT.test(name);
}

// 품목명 → 목록에 보일 기본 이름(한글 쪽 첫 조각, 등급·괄호·홍보 꼬리표 뺌). 제품이 아니면 "".
export function catalogLabel(productName: string) {
  if (!productName.trim() || isNonProduct(productName)) return "";
  return (nameParts(productName)[0] ?? []).join(" ");
}

// 품목명별 건수 → 기본 이름 목록(많이 팔린 순). 같은 기본 이름은 합치고, 띄어쓰기가 다르면 많이 쓴 쪽 이름을 보인다.
export function buildCatalog(rows: Array<{ name: string; count: number }>): string[] {
  const merged = new Map<string, { label: string; count: number; best: number }>();
  for (const row of rows) {
    const label = catalogLabel(row.name);
    const key = nameKey(label);
    if (!key) continue;
    const item = merged.get(key);
    if (!item) merged.set(key, { label, count: row.count, best: row.count });
    else {
      item.count += row.count;
      if (row.count > item.best) Object.assign(item, { label, best: row.count });
    }
  }
  return Array.from(merged.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .map((item) => item.label);
}

export function catalogIndex(labels: string[]): CatalogIndex | null {
  const labelOf = new Map<string, string>();
  for (const label of labels) {
    const key = nameKey(label);
    if (key && !key.includes("|") && !labelOf.has(key)) labelOf.set(key, label);
  }
  if (!labelOf.size) return null;
  return { labels: Array.from(labelOf.values()), keys: Array.from(labelOf.keys()), labelOf, found: new Map() };
}

// 낱말 목록(쉼표·줄바꿈으로 나눔)
export function splitKeywords(value: string) {
  return Array.from(new Set(value.split(/[,\n]/).map((item) => item.trim()).filter(Boolean)));
}

export type KeywordPreview = {
  keyword: string;
  // exact: 목록의 그 제품만 · all: '전체' — 이름이 들어간 제품 모두 · word: 목록에 없는 낱말(들어 있으면 맞음) · none: 맞는 제품 없음
  mode: "exact" | "all" | "word" | "none";
  word: string; // '전체'를 뗀 낱말
  grade: string; // 낱말에 적은 등급
  matched: string[]; // 걸리는 제품(많이 팔린 순)
  similar: string[]; // 이름은 비슷하지만 빠지는 제품(exact 일 때만)
};

// 낱말 하나에 실제로 걸리는 제품과, 비슷하지만 빠지는 제품 — 목록 이름(등급 없음)으로 맞춰 본다.
export function previewKeyword(keyword: string, index: CatalogIndex): KeywordPreview {
  const word = keyword.replace(ALL_SUFFIX, "").trim();
  const grade = writtenGrade(word);
  const base = nameKey(word);
  const matched = index.labels.filter((label) => keywordMatches(keyword, label, index, grade || undefined));
  const exact = !ALL_SUFFIX.test(keyword) && Boolean(base) && index.labelOf.has(base);
  // 비슷한 제품 — 낱말의 글자 조각이 모두 들어간 이름(어순이 달라도: '애니멀 스퀴지보' ↔ '스퀴지보 애니멀').
  const pieces = (nameParts(word)[0] ?? []).map((piece) => piece.toLowerCase());
  const similar =
    exact && pieces.length
      ? index.labels.filter((label) => !matched.includes(label) && pieces.every((piece) => nameKey(label).includes(piece)))
      : [];
  return {
    keyword,
    mode: exact ? "exact" : ALL_SUFFIX.test(keyword) ? (matched.length ? "all" : "none") : matched.length ? "word" : "none",
    word,
    grade,
    matched,
    similar,
  };
}

// 글(상품명·옵션)에서 읽은 목록 제품 이름 — 관리 화면의 '읽은 제품' 표시·규칙 낱말 기본값.
export function productLabelsIn(text: string, index: CatalogIndex) {
  const key = nameKey(text);
  return Array.from(textProducts(text, index))
    .sort((a, b) => key.indexOf(a) - key.indexOf(b))
    .map((name) => index.labelOf.get(name) ?? name);
}

// 제품 이름 찾기 — 이름이 들어간 제품(많이 팔린 순)과, 그 글자가 들어간 '묶음'(여러 제품에 공통인 낱말 + 전체).
export function searchCatalog(query: string, index: CatalogIndex, limit = 30) {
  const q = squash(query.replace(ALL_SUFFIX, ""));
  if (!q) return { products: index.labels.slice(0, limit), groups: [] as Array<{ word: string; count: number }> };
  const products = index.labels.filter((label) => nameKey(label).includes(q) || squash(label).includes(q));
  const words = new Map<string, number>();
  for (const label of index.labels) {
    for (const piece of new Set(label.split(/\s+/))) {
      if (squash(piece).includes(q)) words.set(piece, (words.get(piece) ?? 0) + 1);
    }
  }
  const groups = Array.from(words.entries())
    .map(([word]) => ({ word, count: index.labels.filter((label) => nameKey(label).includes(nameKey(word))).length }))
    .filter((group) => group.count >= 2)
    .sort((a, b) => b.count - a.count || a.word.length - b.word.length)
    .slice(0, 3);
  return { products: products.slice(0, limit), groups };
}
