// 내 제품 맞춤 안내 — 상품명에서 등급 읽기, 추천 표 한 줄 맞추기(화면·서버 공용, DB 없음).

// 상품명에 적힌 등급. 길게 적힌 것부터 본다('프리미엄 플러스' 안에 '프리미엄'이 들어 있어서).
export const PRODUCT_GRADES = ["프리미엄 플러스", "프리미엄", "스탠다드"] as const;
export type ProductGrade = (typeof PRODUCT_GRADES)[number];

// 추천 표의 등급 조건 — "" 는 등급과 관계없이.
export const GUIDE_GRADES = ["", ...PRODUCT_GRADES] as const;
export type GuideGrade = (typeof GUIDE_GRADES)[number];

export const GUIDE_GRADE_LABEL: Record<GuideGrade, string> = {
  "": "등급 상관없음",
  "프리미엄 플러스": "프리미엄 플러스",
  프리미엄: "프리미엄",
  스탠다드: "스탠다드",
};

const GRADE_PATTERNS: Array<[ProductGrade, RegExp]> = [
  ["프리미엄 플러스", /프리미엄\s*플러스|premium\s*plus|premium\+/i],
  ["프리미엄", /프리미엄|premium/i],
  ["스탠다드", /스탠다드|standard/i],
];

// 띄어쓰기·대소문자를 무시하고 비교한다.
export function squash(value: string) {
  return value.replace(/\s+/g, "").toLowerCase();
}

// 상품명·옵션에 적힌 등급. 적혀 있지 않으면 "".
export function writtenGrade(text: string): ProductGrade | "" {
  for (const [grade, pattern] of GRADE_PATTERNS) if (pattern.test(text)) return grade;
  return "";
}

// 등급을 보지 않는 제품 — 스퀴지보·메이트 인형, 커버, 케어서비스, 러그·슬리퍼 같은 소품.
// 판매 기록에서 등급이 한 번도 적힌 적 없는 종류다. 롤 메이트는 등급을 붙여 팔아서 뺀다(2026-12-17).
// 상품명만 본다(옵션의 '커버: 그레이' 같은 글에 속지 않게). 괄호 안 글도 보지 않는다.
const GRADELESS = /스퀴지보|squeezibo|커버|\bcover\b|케어\s*서비스|러그|\brug\b|슬리퍼|slipper|키캡|물감|이어\s*머프|월\s*아트/i;
const MATE = /메이트|\bmate\b/i;
const ROLL_MATE = /롤\s*메이트|\broll\s*mate\b/i;

export function isGradeless(name: string) {
  const text = name.replace(/\([^)]*\)/g, " ");
  return GRADELESS.test(text) || (MATE.test(text) && !ROLL_MATE.test(text));
}

// 제품 등급 — 상품명·옵션에 적힌 등급. 적혀 있지 않으면 스탠다드로 본다(CS 확인, 2026-12-17).
// 등급을 보지 않는 제품은 적혀 있지 않으면 "" — 화면에 등급 배지를 붙이지 않고, 등급을 고른 안내에도 맞지 않는다.
export function productGrade(name: string, option = ""): ProductGrade | "" {
  return writtenGrade(`${name} ${option}`) || (isGradeless(name) ? "" : "스탠다드");
}

export type GuideRule = { keywords: string[]; grade?: string; minMonths?: number; maxMonths?: number };

// 구매일(YYYY-MM-DD)부터 오늘까지 꽉 찬 개월 수. 날짜를 모르면 null.
export function monthsBetween(fromDay: string, toDay: string): number | null {
  const from = /^(\d{4})-(\d{2})-(\d{2})/.exec(fromDay);
  const to = /^(\d{4})-(\d{2})-(\d{2})/.exec(toDay);
  if (!from || !to) return null;
  const months = (Number(to[1]) - Number(from[1])) * 12 + (Number(to[2]) - Number(from[2])) - (Number(to[3]) < Number(from[3]) ? 1 : 0);
  return Math.max(0, months);
}

// 구매 후 기간 조건 — minMonths 개월 이상 지났고 maxMonths 개월이 안 됐을 때(0 은 조건 없음).
//  monthsSince: undefined 면 기간을 보지 않는다(관리자 미리 보기에서 구매 연월을 비웠을 때),
//               null 이면 구매일을 모르는 것 — 기간 조건이 있는 안내는 보이지 않는다.
export function periodMatches(guide: GuideRule, monthsSince: number | null | undefined) {
  const min = guide.minMonths ?? 0;
  const max = guide.maxMonths ?? 0;
  if (!min && !max) return true;
  if (monthsSince === undefined) return true;
  if (monthsSince === null) return false;
  return (!min || monthsSince >= min) && (!max || monthsSince < max);
}

// 관리자 화면에 보일 기간 조건 글 — 조건이 없으면 "".
export function periodLabel(guide: GuideRule) {
  const min = guide.minMonths ?? 0;
  const max = guide.maxMonths ?? 0;
  if (min && max) return `구매 후 ${min}개월 이상 ${max}개월 미만`;
  if (min) return `구매 후 ${min}개월 이상`;
  if (max) return `구매 후 ${max}개월 미만`;
  return "";
}

// ── 제품 이름으로 맞추기 ──────────────────────────────────────────────────────────
// 제품 이름 목록(판매 기록 품목명, productCatalog.ts)이 있으면 낱말을 '그 제품'으로만 맞춘다.
//  - 목록에 있는 이름(맥스): 그 이름이 더 긴 다른 제품 이름(롤 맥스·맥스 커버·케어서비스 맥스) 안에만 있으면 맞지 않는다.
//  - 목록에 없는 낱말(스퀴지보), 끝에 '전체'를 붙인 낱말(맥스 전체): 상품명에 들어 있기만 하면 맞는다.
//  - 목록이 없으면(불러오지 못함) 예전처럼 들어 있기만 하면 맞는다.

// 홍보 꼬리표 — [증정]·[판매종료]·[무료배송] 같은 것은 이름에서 뺀다. [포켓몬스터] 같은 것은 이름의 한 낱말로 둔다.
const PROMO_TAG = /증정|사은품|판매\s*종료|단종|특가|할인|한정|리퍼|무료|배송|이벤트|품절|입고|예약|\bbest\b|\bnew\b|\bsale\b|\bhot\b/i;
// 이름에서 빼는 등급 글자(붙여 써도 뺀다)와, 따로 떨어져 있을 때만 빼는 낱말(브랜드·'프로' 등급·충전재 표시).
const NAME_GRADE = /프리미엄\s*플러스|프리미엄\s*\+|프리미엄|스탠다드|premium\s*plus|premium\s*\+|premium|standard/gi;
const NAME_DROP = /^(요기보|yogibo|샐리필|sallyfeel|프로|pro|플러스|plus|epp|hrf)$/i;
// 이름 조각을 나누는 글자 — 한글/영문 이름(" / "), 상품명과 옵션(" | "), 옵션 칸("색상=그레이").
const NAME_SPLIT = /[|/,·:=;\n]+/;
export const ALL_SUFFIX = /\s*전체\s*$/;

// 제품 이름의 낱말 — 조각마다 배열로. 예: "맥스 프리미엄(EPP) / MAX PREMIUM" → [["맥스"], ["MAX"]].
export function nameParts(text: string): string[][] {
  return text
    .replace(/\[([^\]]*)\]|【([^】]*)】/g, (_match, a?: string, b?: string) => {
      const tag = a ?? b ?? "";
      return PROMO_TAG.test(tag) ? " " : ` ${tag} `;
    })
    .replace(/\([^)]*\)|（[^）]*）/g, " | ")
    .replace(NAME_GRADE, " ")
    .split(NAME_SPLIT)
    .map((segment) => segment.split(/\s+/).filter((word) => word && !NAME_DROP.test(word)))
    .filter((words) => words.length);
}

// 비교용 제품 이름 — 띄어쓰기를 없애고 조각은 '|'로 나눈다(조각을 넘는 이름이 생기지 않게).
export function nameKey(text: string) {
  return nameParts(text)
    .map((words) => words.join("").toLowerCase())
    .join("|");
}

// 제품 이름 목록을 맞추기 좋게 바꾼 것(productCatalog.ts 의 catalogIndex 로 만든다).
export type CatalogIndex = {
  labels: string[]; // 화면에 보일 이름(많이 팔린 순)
  keys: string[]; // 비교용 이름(nameKey)
  labelOf: Map<string, string>; // 비교용 이름 → 화면 이름
  found: Map<string, Set<string>>; // 글마다 찾은 제품(다시 계산하지 않게)
};

// 글(상품명·옵션)에 '그 제품'으로 들어 있는 목록 이름 — 더 긴 목록 이름 안에 든 짧은 이름(롤 맥스 안의 맥스)은 뺀다.
export function textProducts(text: string, index: CatalogIndex): Set<string> {
  const cached = index.found.get(text);
  if (cached) return cached;
  const key = nameKey(text);
  const spots: Array<[number, number, string]> = [];
  for (const name of index.keys) {
    for (let at = key.indexOf(name); at >= 0; at = key.indexOf(name, at + 1)) spots.push([at, at + name.length, name]);
  }
  const products = new Set<string>();
  for (const [start, end, name] of spots) {
    if (!spots.some(([s, e]) => s <= start && e >= end && e - s > end - start)) products.add(name);
  }
  if (index.found.size > 5000) index.found.clear();
  index.found.set(text, products);
  return products;
}

// 낱말 하나가 상품명·옵션에 맞는가. 낱말에 등급을 적었으면(맥스 프리미엄) 그 등급 제품에만 맞는다.
//  grade: 그 제품의 등급(모르면 글에서 읽는다).
export function keywordMatches(keyword: string, text: string, index: CatalogIndex | null, grade?: string) {
  const all = ALL_SUFFIX.test(keyword);
  const word = keyword.replace(ALL_SUFFIX, "").trim();
  const raw = squash(word);
  if (!raw) return false;
  const base = nameKey(word);
  const wanted = writtenGrade(word);
  const gradeOk = () => !wanted || (grade ?? productGrade(text)) === wanted;
  if (index && !all && base && index.labelOf.has(base)) return textProducts(text, index).has(base) && gradeOk();
  if (squash(text).includes(raw)) return true;
  return Boolean(base) && !base.includes("|") && nameKey(text).includes(base) && gradeOk();
}

// 낱말 중 하나가 상품명·옵션에 맞고(keywordMatches), 등급·구매 후 기간 조건까지 맞으면 true.
export function guideMatches(guide: GuideRule, productText: string, productGrade: string, monthsSince?: number | null, catalog: CatalogIndex | null = null) {
  const keywordHit = guide.keywords.some((keyword) => keywordMatches(keyword, productText, catalog, productGrade));
  if (!keywordHit) return false;
  // 예전에 저장된 "none"(등급 표시 없음)은 이제 스탠다드와 같다.
  const want = guide.grade === "none" ? "스탠다드" : (guide.grade ?? "");
  if (want && productGrade !== want) return false;
  return periodMatches(guide, monthsSince);
}
