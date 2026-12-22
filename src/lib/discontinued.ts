// 판매 종료된 제품·등급을 고객에게 보이는 글에서 지운다(화면·서버 공용, DB 없음).
// 원문(FAQ·응대 자산·제품 맞춤 안내)은 그대로 두고, 고객 화면·AI 답변·상담 도우미로 내보낼 때만 지운다.
//  - 한 줄 안의 나열('스탠다드 / 프리미엄 / 프리미엄 플러스')에서는 그 낱말만 뺀다.
//  - 그래도 남는 줄은 줄째로 빼고, 그 줄이 '3. 프리미엄플러스 비즈' 같은 소제목이면 아래 설명(빈 줄·다음 번호 전까지)도 뺀다.
//  - 질문 자체가 그 제품 이야기면 글을 통째로 숨긴다.
import { kstToday } from "@/lib/liveChatHours";

export type DiscontinuedItem = { label: string; from: string; pattern: string };

// from: 이 날(KST)부터 지운다. 프리미엄 플러스는 2027-01-18 까지 판매(CS 요청, 2026-12-22).
export const DISCONTINUED: DiscontinuedItem[] = [
  { label: "프리미엄 플러스", from: "2027-01-19", pattern: String.raw`프리미엄\s*플러스|프리미엄\s*\+|premium\s*plus|premium\s*\+` },
];

// DISCONTINUED_TODAY: 시험 서버에서 날짜를 당겨 보는 용도(운영에는 넣지 않는다).
export function activeDiscontinued(today = (typeof process !== "undefined" && process.env.DISCONTINUED_TODAY) || kstToday()) {
  return DISCONTINUED.filter((item) => today >= item.from);
}

function mentionRe(items: DiscontinuedItem[]) {
  return new RegExp(items.map((item) => `(?:${item.pattern})`).join("|"), "i");
}

export function mentionsDiscontinued(text: string, items = activeDiscontinued()) {
  return items.length > 0 && mentionRe(items).test(text);
}

const SEP = String.raw`\s*(?:[·/,，、|]|→|->|및|또는|혹은)\s*`;
const SUFFIX = String.raw`(?:\s*(?:비즈|충전재))?`;
const LIST_MARK = /^\s*(?:[①-⑳]|\(?\d{1,2}[.)]|[-•*▶■□◆◇]|\[)/;

// 한 줄 안의 나열에서 낱말만 뺀다(앞이나 뒤의 구분 기호와 함께).
// 같은 줄의 '총 3가지'·'3종' 같은 개수도 뺀 만큼 줄인다.
function stripInline(line: string, items: DiscontinuedItem[]) {
  let out = line;
  let removed = 0;
  const drop = () => {
    removed += 1;
    return "";
  };
  for (const item of items) {
    const word = `(?:${item.pattern})${SUFFIX}`;
    out = out.replace(new RegExp(`${SEP}${word}`, "gi"), drop).replace(new RegExp(`${word}${SEP}`, "gi"), drop);
  }
  if (removed) out = out.replace(/(\d+)(\s*(?:가지|종류|종))/g, (_, count: string, unit: string) => `${Math.max(1, Number(count) - removed)}${unit}`);
  return out;
}

export function cleanDiscontinuedText(text: string, items = activeDiscontinued()) {
  if (!items.length || !mentionsDiscontinued(text, items)) return text;
  const re = mentionRe(items);
  const out: string[] = [];
  let skipping = false;
  for (const line of text.split("\n")) {
    if (skipping) {
      if (!line.trim() || LIST_MARK.test(line)) skipping = false;
      else continue;
    }
    const stripped = stripInline(line, items);
    if (!re.test(stripped)) {
      out.push(stripped);
      continue;
    }
    // 줄째로 뺀다. 짧은 소제목(번호로 시작)이면 아래 설명 단락도 함께 뺀다.
    if (LIST_MARK.test(line) && line.trim().length <= 40) skipping = true;
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

// 상품명·옵션처럼 짧은 이름 — 그 낱말만 빼고 띄어쓰기를 정리한다('요기보 맥스 프리미엄 플러스' → '요기보 맥스').
export function stripDiscontinuedName(name: string, items = activeDiscontinued()) {
  if (!items.length || !mentionsDiscontinued(name, items)) return name;
  let out = name;
  for (const item of items) out = out.replace(new RegExp(`\\s*\\(?\\s*(?:${item.pattern})\\s*\\)?`, "gi"), " ");
  return out.replace(/\s*\/\s*$/, "").replace(/\s{2,}/g, " ").trim();
}

// 질문·답변·낱말 묶음. 질문이 그 제품 이야기면 null(숨김).
export function cleanDiscontinuedFaq<T extends { question: string; answer: string; keywords?: string[] }>(
  faq: T,
  items = activeDiscontinued(),
): T | null {
  if (!items.length) return faq;
  const question = cleanDiscontinuedText(faq.question, items);
  if (!question.trim() || mentionsDiscontinued(question, items)) return null;
  const all = `${faq.question}\n${faq.answer}\n${(faq.keywords ?? []).join(" ")}`;
  if (!mentionsDiscontinued(all, items)) return faq;
  const answer = cleanDiscontinuedText(faq.answer, items);
  if (!answer.trim()) return null;
  return {
    ...faq,
    question,
    answer,
    ...(faq.keywords ? { keywords: faq.keywords.filter((keyword) => !mentionsDiscontinued(keyword, items)) } : {}),
  };
}

export function cleanDiscontinuedList<T extends { question: string; answer: string; keywords?: string[] }>(
  faqs: T[],
  items = activeDiscontinued(),
): T[] {
  if (!items.length) return faqs;
  return faqs.map((faq) => cleanDiscontinuedFaq(faq, items)).filter((faq): faq is T => faq !== null);
}

// AI 지시문에 덧붙일 한 줄 — 지울 것이 없으면 "".
export function discontinuedPromptNote(items = activeDiscontinued()) {
  if (!items.length) return "";
  const names = items.map((item) => `'${item.label}'`).join(", ");
  return `\n\n[판매 종료] ${names} 제품·충전재는 판매가 끝났습니다. 답변에서 이 이름을 언급하거나 권하지 마세요.`;
}
