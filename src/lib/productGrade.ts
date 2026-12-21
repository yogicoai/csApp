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

// 낱말 중 하나가 상품명·옵션에 들어 있고, 등급·구매 후 기간 조건까지 맞으면 true.
export function guideMatches(guide: GuideRule, productText: string, productGrade: string, monthsSince?: number | null) {
  const text = squash(productText);
  const keywordHit = guide.keywords.some((keyword) => squash(keyword) && text.includes(squash(keyword)));
  if (!keywordHit) return false;
  // 예전에 저장된 "none"(등급 표시 없음)은 이제 스탠다드와 같다.
  const want = guide.grade === "none" ? "스탠다드" : (guide.grade ?? "");
  if (want && productGrade !== want) return false;
  return periodMatches(guide, monthsSince);
}
