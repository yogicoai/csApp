// 내 제품 찾기 — 고객이 넣은 이름 + 휴대폰 번호가 같은 주문의 주문자(또는 받는 분)와 둘 다 맞을 때만
// 최근 3년 구매 제품을 찾는다(서버 전용). 고객에게는 제품명·옵션·등급(상품명에서 읽음)·구매처·구매 연월·정품 인증 여부만 돌려준다.
//  찾는 곳: 자사몰(cafe24) · 스마트스토어·매장 택배(onlineData) · 매장·기타 판매처(admichat 판매 기록, 정품 인증 포함)
//  cafe24 서명으로 확인한 로그인 회원은 이름·번호 없이 — 자사몰은 회원 주문으로, 다른 곳은 회원 연락처로(lookupMemberPurchases).
import { createHash } from "node:crypto";
import { findSalesRecords, isSalesRecordConfigured, type SalesRecord } from "@/lib/admichatSales";
import { isCafe24Configured } from "@/lib/cafe24/api";
import { type OrderCandidate, getMemberContact, searchOrdersByMember, searchOrdersByPhone } from "@/lib/cafe24/service";
import { connectDB } from "@/lib/db";
import { kstToday, shiftDay } from "@/lib/liveChatHours";
import { isOnlineDataConfigured, searchOtherChannelOrdersByNameAndPhone } from "@/lib/onlineData";
import { type CatalogIndex, monthsBetween, productGrade, squash } from "@/lib/productGrade";
import { isNonProduct } from "@/lib/productCatalog";
import { loadCatalogIndex } from "@/lib/productCatalogServer";
import { type ProductGuideView, listProductGuides, matchGuides } from "@/lib/productGuides";
import { activeDiscontinued, cleanDiscontinuedText, mentionsDiscontinued, stripDiscontinuedName } from "@/lib/discontinued";
import { filterFaqsByChannel } from "@/lib/faqVisibility";
import { RELATED_TOTAL, type RelatedFaq, relatedFaqsFor } from "@/lib/relatedFaqs";
import { listProductFaqRules } from "@/lib/relatedFaqsServer";
import { getPublishedFaqs } from "@/lib/repositories/faqRepository";
import { PurchaseLookupFailure } from "@/models/PurchaseLookupFailure";

export const PURCHASE_LOOKUP_YEARS = 3;
const LOOKUP_DAYS = 365 * PURCHASE_LOOKUP_YEARS;
const WINDOW_DAYS = 89; // cafe24 주문 검색은 한 번에 3개월까지, onlineData 는 92일까지
const CAFE24_CONCURRENCY = 2;
const ONLINEDATA_CONCURRENCY = 3;
export const MAX_FAILURES = 5; // 1시간 안에 같은 IP·같은 번호로 이만큼 틀리면 잠시 막는다
const PRODUCT_LIMIT = 30;

export type PurchasedProduct = { name: string; option: string; grade: string; channel: string; month: string; certified: boolean };
export type PurchaseGuide = { id: string; title: string; answer: string; products: string[] };
// unavailable: 불러오지 못한 곳(예: "스마트스토어·매장 택배") — 화면이 '일부를 못 불러왔다'고 알려 준다.
export type PurchaseLookupResult = { products: PurchasedProduct[]; guides: PurchaseGuide[]; faqs: RelatedFaq[]; unavailable: string[] };

export const MALL_SOURCE = "자사몰";
export const OTHER_SOURCE = "스마트스토어·매장 택배";
export const SALES_SOURCE = "매장·기타 판매처";

const SKIP_STATUS = /취소|반품|환불/;

// 주문 상태는 상품마다의 상태를 " · " 로 이어 붙인 것 — 모든 상품이 취소·반품·환불일 때만 뺀다
// (한 상품만 취소된 주문에서 받은 제품까지 빠지지 않게).
export function isFullyCanceled(status: string) {
  const parts = status.split("·").map((part) => part.trim()).filter(Boolean);
  return parts.length > 0 && parts.every((part) => SKIP_STATUS.test(part));
}

function failureKeys(ip: string, digits: string) {
  const phoneHash = createHash("sha256").update(`purchase-lookup:${digits}`).digest("hex").slice(0, 32);
  return [ip && `ip:${ip}`, `phone:${phoneHash}`].filter(Boolean) as string[];
}

export async function isLookupLocked(ip: string, digits: string) {
  await connectDB();
  for (const key of failureKeys(ip, digits)) {
    if ((await PurchaseLookupFailure.countDocuments({ key })) >= MAX_FAILURES) return true;
  }
  return false;
}

export async function recordLookupFailure(ip: string, digits: string) {
  await connectDB();
  await PurchaseLookupFailure.insertMany(failureKeys(ip, digits).map((key) => ({ key })));
}

// 오늘부터 거꾸로 3개월씩 자른 주문일 범위
export function lookupWindows(today: string, days = LOOKUP_DAYS) {
  const windows: Array<{ from: string; to: string }> = [];
  for (let end = 0; end < days; end += WINDOW_DAYS + 1) {
    const to = shiftDay(today, -end);
    const from = shiftDay(today, -Math.min(end + WINDOW_DAYS, days));
    windows.push({ from, to });
  }
  return windows;
}

async function mapLimit<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>) {
  const results: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await worker(items[index]);
      }
    }),
  );
  return results;
}

// 이름이 그 주문의 (번호가 맞은) 주문자 또는 받는 분과 같은가
export function nameMatches(order: OrderCandidate, name: string) {
  const want = squash(name);
  if (!want) return false;
  const buyer = order.matchedBy.includes("buyer") && squash(order.buyerName) === want;
  const receiver = order.matchedBy.includes("receiver") && squash(order.receiverName) === want;
  return buyer || receiver;
}

// onlineData(스마트스토어·매장 택배)가 돌려준 가려진 주문자 이름(홍**)과 입력한 이름을 한 번 더 맞춰 본다.
// onlineData 가 이미 이름·번호로 걸러서 주지만, 첫 글자와 길이까지 같은지 여기서도 확인한다.
//  onlineData 의 가리기: 첫 글자 + '*'(최대 3개) — 그래서 길이는 4글자까지만 비교할 수 있다.
//  매장 택배 원본 이름에 띄어쓰기가 있으면(홍 길동) 가린 글자 수가 더 길어질 수 있어(홍***) 짧은 쪽만 막는다.
export function maskedNameMatches(masked: string, name: string) {
  const shown = squash(masked);
  const want = squash(name);
  if (!shown || !want) return false;
  if (!shown.includes("*")) return shown === want;
  return /^[^*]\*+$/.test(shown) && shown[0] === want[0] && shown.length >= Math.min(want.length, 4);
}

// mall: false 면 자사몰 번호 검색은 건너뛴다(회원 확인 조회는 자사몰을 회원 주문으로 따로 찾는다).
async function findOrders(name: string, digits: string, { mall = true }: { mall?: boolean } = {}) {
  const today = kstToday();
  const orders: OrderCandidate[] = []; // 자사몰(cafe24) — 번호가 맞은 쪽 이름을 여기서 맞춘다
  const otherOrders: OrderCandidate[] = []; // 스마트스토어·매장 택배(onlineData) — 이름이 가려져 온다
  const unavailable: string[] = [];
  let anyOk = false;

  const tasks: Promise<void>[] = [];
  if (mall && isCafe24Configured()) {
    tasks.push(
      (async () => {
        const results = await mapLimit(lookupWindows(today), CAFE24_CONCURRENCY, async ({ from, to }) => {
          try {
            return await searchOrdersByPhone(digits, from, to);
          } catch (error) {
            console.warn("[purchase-lookup] 자사몰 주문 찾기 실패", error instanceof Error ? error.message : error);
            return undefined;
          }
        });
        // 한 기간이라도 못 불러왔으면(오류·번호 검색 불가) 자사몰은 '일부 못 불러옴'으로 알린다.
        if (results.some((result) => !result)) unavailable.push(MALL_SOURCE);
        for (const result of results) {
          if (result) {
            anyOk = true;
            orders.push(...result.orders);
          }
        }
      })(),
    );
  }
  if (isOnlineDataConfigured()) {
    tasks.push(
      (async () => {
        const results = await mapLimit(lookupWindows(today), ONLINEDATA_CONCURRENCY, async ({ from, to }) => {
          try {
            return await searchOtherChannelOrdersByNameAndPhone(name, digits, from, to);
          } catch (error) {
            console.warn("[purchase-lookup] 스마트스토어·매장 주문 찾기 실패", error instanceof Error ? error.message : error);
            return undefined;
          }
        });
        if (results.some((result) => !result)) unavailable.push(OTHER_SOURCE);
        for (const result of results) {
          if (result) {
            anyOk = true;
            otherOrders.push(...result);
          }
        }
      })(),
    );
  }
  let sales: SalesRecord[] = []; // 매장·기타 판매처(admichat 판매 기록) — 번호로 찾고 이름은 그 안에서 맞춘다
  if (isSalesRecordConfigured()) {
    tasks.push(
      (async () => {
        try {
          sales = await findSalesRecords(name, digits, shiftDay(today, -LOOKUP_DAYS));
          anyOk = true;
        } catch (error) {
          console.warn("[purchase-lookup] 매장·기타 판매 기록 찾기 실패", error instanceof Error ? error.message : error);
          unavailable.push(SALES_SOURCE);
        }
      })(),
    );
  }
  await Promise.all(tasks);
  if (!anyOk && tasks.length) throw new Error("구매 내역을 불러오지 못했어요.");
  return {
    orders: [
      ...orders.filter((order) => nameMatches(order, name)),
      ...otherOrders.filter((order) => maskedNameMatches(order.buyerName, name)),
    ].filter((order) => !isFullyCanceled(order.status)),
    sales,
    unavailable: [MALL_SOURCE, OTHER_SOURCE, SALES_SOURCE].filter((source) => unavailable.includes(source)),
  };
}

// 주문일 — 매장 택배 사본에는 주문일이 없고 발송일만 있어(덧붙임 "발송일 YYYY-MM-DD") 그걸로 대신한다.
export function orderDay(order: OrderCandidate) {
  if (order.orderDate) return order.orderDate.slice(0, 10);
  return order.note?.match(/발송일 (\d{4}-\d{2}-\d{2})/)?.[1] ?? "";
}

// 화면에 보일 상품명 — 앞에 붙은 홍보 꼬리표([리퍼 한정수량] [무료배송] 같은 것)를 뗀다. 다 떼면 비면 원래대로.
export function displayName(raw: string) {
  const name = raw.replace(/^(\s*\[[^\]]*\]\s*)+/, "").trim();
  return name || raw.trim();
}

// 화면에 보일 옵션 — cafe24 의 "색상=Light Grey" 를 "색상: Light Grey" 로.
export function displayOption(raw: string) {
  return raw.replace(/\s*=\s*/g, ": ").trim();
}

// onlineData(스마트스토어)는 "상품명(옵션)" 을 한 줄로 준다. 끝 괄호 안이 네이버 옵션 모양("색상: 그레이")일 때만
// 옵션으로 떼어 자사몰처럼 아랫줄에 보인다. 콜론이 없는 괄호(요기보 서포트(네이비))는 이름에 그대로 둔다.
export function splitOptionSuffix(text: string) {
  const value = text.trim();
  if (!value.endsWith(")")) return { name: value, option: "" };
  let depth = 0;
  for (let i = value.length - 1; i >= 0; i--) {
    if (value[i] === ")") depth += 1;
    if (value[i] === "(") depth -= 1;
    if (depth > 0) continue;
    const name = value.slice(0, i).trim();
    const option = value.slice(i + 1, -1).trim();
    return name && option.includes(":") ? { name, option } : { name: value, option: "" };
  }
  return { name: value, option: "" };
}

// 제품이 아닌 줄(쇼핑백·배송비·정산 줄 등)은 목록에서 뺀다 — 기준은 제품 이름 목록과 같이 쓴다(productCatalog.ts).
export { isNonProduct };

// 서버 안에서만 쓰는 제품 한 줄 — day: 구매일(YYYY-MM-DD, 구매 후 기간 조건용),
// matchText: 추천 안내를 맞출 때 쓰는 원래 상품명·옵션(둘 다 고객에게는 보내지 않는다).
//  상품명과 옵션은 " | "로 나눠 둔다 — 상품명 끝과 옵션 앞(맥스 + 커버 색상)이 붙어 다른 제품 이름(맥스 커버)으로 읽히지 않게.
export type ProductEntry = { product: PurchasedProduct; matchText: string; day: string };

// 주문 → 제품 줄(합치기 전). onlineData 는 "상품명(옵션) x수량" 한 줄로 준다 — 수량은 떼고, 옵션은 옵션 칸으로 나눈다.
export function orderEntries(orders: OrderCandidate[]): ProductEntry[] {
  const entries: ProductEntry[] = [];
  for (const order of orders) {
    const day = orderDay(order);
    for (const item of order.items) {
      const raw = item.name.trim();
      const original = order.channel === "자사몰" ? raw : raw.replace(/\s+x\d+$/i, "").trim();
      if (!original || isNonProduct(original)) continue;
      const parts = order.channel === "자사몰" || item.option ? { name: original, option: item.option } : splitOptionSuffix(original);
      const name = displayName(parts.name);
      const option = displayOption(parts.option);
      entries.push({
        // 등급은 홍보 꼬리표를 뗀 상품명·옵션에서 읽는다([프리미엄 특가] 같은 꼬리표에 속지 않게).
        product: { name, option, grade: productGrade(name, option), channel: order.channel, month: day.slice(0, 7), certified: false },
        matchText: [original, item.option.trim()].filter(Boolean).join(" | "),
        day,
      });
    }
  }
  return entries;
}

// 판매 기록의 품목명은 "냅 엑스 로고 / NAP X LOGO", 규격은 "다크 그레이 / Dark Grey" 꼴 — 화면에는 한글 쪽만 보인다.
//  "…플러스/ CATERPILLAR…"처럼 한쪽만 띄어 쓴 것도 나눈다(띄어쓰기 없는 '도서산간/제주도'는 그대로).
export function koreanPart(text: string) {
  return text.split(/\s+\/\s*|\s*\/\s+/)[0].trim() || text.trim();
}

// 판매 기록 거래처명 → 화면 구매처(홈페이지는 자사몰). 자사몰·스마트스토어는 cafe24·onlineData 로 3년치를 이미 찾으므로
// 판매 기록은 그 제품에 정품 인증 표시를 붙이는 데만 쓴다.
const SALES_CHANNEL_LABEL: Record<string, string> = { 홈페이지: "자사몰" };
const COVERED_CHANNELS = new Set(["자사몰", "스마트스토어"]);
const COVERED_DAYS = 14; // 판매 기록 날짜와 주문일이 이만큼 안이면 같은 구매로 본다
const STORE_SHIP_DAYS: [number, number] = [-7, 90]; // 매장 판매일 → 매장 택배 발송일(예약 출고 포함)

export function salesEntries(records: SalesRecord[]): ProductEntry[] {
  return records.flatMap((record) => {
    if (!record.productName.trim() || isNonProduct(record.productName)) return [];
    const name = displayName(koreanPart(record.productName));
    const option = koreanPart(record.spec);
    return [
      {
        product: {
          name,
          option,
          grade: productGrade(record.productName, record.spec),
          channel: SALES_CHANNEL_LABEL[record.channel] ?? record.channel,
          month: record.day.slice(0, 7),
          certified: record.certified,
        },
        matchText: [record.productName, record.spec.trim()].filter(Boolean).join(" | "),
        day: record.day,
      },
    ];
  });
}

const daysApart = (later: string, earlier: string) => (Date.parse(later) - Date.parse(earlier)) / 86_400_000;

// 판매 기록 줄을 다른 곳에서 찾은 제품과 합친다. 같은 구매인지는 날짜가 가깝고, 판매 기록 품목명의 첫 낱말
// (예: "맥스 프리미엄 / MAX PREMIUM" → "맥스", '요기보'는 건너뜀)이 그쪽 상품명에 들어 있는지로 본다.
//  - 자사몰·스마트스토어 줄: 이미 보이는 같은 제품에 정품 인증만 붙인다. 못 찾았는데 정품 인증된 줄이면 따로 보인다.
//  - 매장·기타 판매처 줄: 그대로 보이고, 같은 구매로 보이는 매장 택배(onlineData 사본) 줄은 숨긴다.
export function mergeSalesEntries(base: ProductEntry[], sales: ProductEntry[]): ProductEntry[] {
  const list = base.map((entry) => ({ ...entry, product: { ...entry.product } }));
  const hidden = new Set<ProductEntry>();
  const extra: ProductEntry[] = [];
  for (const sale of sales) {
    const word = squash(sale.product.name.split(/\s+/).find((part) => part && !/^(요기보|yogibo)$/i.test(part)) ?? "");
    const sameProduct = (entry: ProductEntry) => Boolean(word) && squash(entry.matchText).includes(word);
    if (COVERED_CHANNELS.has(sale.product.channel)) {
      const same = list.filter(
        (entry) => entry.product.channel === sale.product.channel && Math.abs(daysApart(entry.day, sale.day)) <= COVERED_DAYS && sameProduct(entry),
      );
      if (same.length) {
        if (sale.product.certified) for (const entry of same) entry.product.certified = true;
      } else if (sale.product.certified) {
        extra.push(sale);
      }
      continue;
    }
    for (const entry of list) {
      if (entry.product.channel !== "매장 택배" || !sameProduct(entry)) continue;
      const gap = daysApart(entry.day, sale.day);
      if (gap >= STORE_SHIP_DAYS[0] && gap <= STORE_SHIP_DAYS[1]) hidden.add(entry);
    }
    extra.push(sale);
  }
  return [...list.filter((entry) => !hidden.has(entry)), ...extra];
}

// 최근 구매 순으로 같은 제품(이름·옵션)은 한 줄만 남긴다 — 정품 인증은 그중 한 줄이라도 됐으면 붙인다.
export function dedupeEntries(entries: ProductEntry[]): ProductEntry[] {
  const seen = new Map<string, ProductEntry>();
  for (const entry of [...entries].sort((a, b) => b.day.localeCompare(a.day))) {
    const key = squash(`${entry.product.name}|${entry.product.option}`);
    const kept = seen.get(key);
    if (kept) {
      if (entry.product.certified) kept.product.certified = true;
      continue;
    }
    seen.set(key, { ...entry, product: { ...entry.product } });
  }
  return Array.from(seen.values()).slice(0, PRODUCT_LIMIT);
}

export function collectProducts(orders: OrderCandidate[], records: SalesRecord[] = []): ProductEntry[] {
  return dedupeEntries(mergeSalesEntries(orderEntries(orders), salesEntries(records)));
}

export function toProducts(orders: OrderCandidate[], records: SalesRecord[] = []): PurchasedProduct[] {
  return collectProducts(orders, records).map((entry) => entry.product);
}

// catalog: 제품 이름 목록 — 있으면 '맥스' 안내가 '롤 맥스'·'맥스 커버'에 붙지 않는다(productGrade.ts keywordMatches).
export function guidesFor(entries: ProductEntry[], guides: ProductGuideView[], today = kstToday(), catalog: CatalogIndex | null = null): PurchaseGuide[] {
  return guides
    .map((guide) => ({
      id: guide.id,
      title: guide.title,
      answer: guide.answer,
      products: Array.from(
        new Set(
          entries
            .filter((entry) => matchGuides([guide], entry.matchText, entry.product.grade, monthsBetween(entry.day, today), catalog).length)
            .map((entry) => entry.product.name),
        ),
      ),
    }))
    .filter((guide) => guide.products.length);
}

// 판매 종료된 등급(프리미엄 플러스 등)은 배지를 붙이지 않고, 그 등급·이름이 들어간 안내는 쓰지 않으며 안내 글에서도 지운다.
export function withoutDiscontinued(entries: ProductEntry[], guides: ProductGuideView[], items = activeDiscontinued()) {
  if (!items.length) return { entries, guides };
  return {
    // 등급 배지를 떼고 보이는 이름·옵션에서도 뺀다(추천 표 맞추기용 matchText 는 그대로).
    entries: entries.map((entry) =>
      mentionsDiscontinued(`${entry.product.grade}\n${entry.product.name}\n${entry.product.option}`, items)
        ? {
            ...entry,
            product: {
              ...entry.product,
              grade: mentionsDiscontinued(entry.product.grade, items) ? "" : entry.product.grade,
              name: stripDiscontinuedName(entry.product.name, items),
              option: stripDiscontinuedName(entry.product.option, items),
            },
          }
        : entry,
    ),
    guides: guides
      .filter((guide) => !mentionsDiscontinued(`${guide.grade}\n${guide.title}`, items))
      .map((guide) => ({ ...guide, answer: cleanDiscontinuedText(guide.answer, items) })),
  };
}

// 구매한 제품 관련 자주 묻는 질문 — 자동으로 고른 글 + CS 규칙. 못 불러와도 조회는 그대로 돌려준다.
async function relatedFaqs(entries: ProductEntry[], channel: string, catalog: CatalogIndex | null): Promise<RelatedFaq[]> {
  if (!entries.length) return [];
  try {
    const [faqs, rules] = await Promise.all([getPublishedFaqs(), listProductFaqRules()]);
    return relatedFaqsFor(
      entries.map((entry) => entry.product.name),
      filterFaqsByChannel(faqs, channel),
      rules,
      RELATED_TOTAL,
      catalog,
    );
  } catch (error) {
    console.error("[purchase-lookup] 관련 FAQ 실패", error instanceof Error ? error.message : error);
    return [];
  }
}

async function buildResult(
  orders: OrderCandidate[],
  sales: SalesRecord[],
  unavailable: string[],
  channel: string,
  allGuides: ProductGuideView[],
  catalog: CatalogIndex | null,
): Promise<PurchaseLookupResult> {
  const { entries, guides } = withoutDiscontinued(collectProducts(orders, sales), allGuides);
  return {
    products: entries.map((entry) => entry.product),
    guides: guidesFor(entries, guides, kstToday(), catalog),
    faqs: await relatedFaqs(entries, channel, catalog),
    unavailable,
  };
}

export async function lookupPurchases(name: string, digits: string, channel = "ownmall"): Promise<PurchaseLookupResult> {
  // 제품 이름 목록은 못 읽어도 오류를 내지 않는다(null → 예전처럼 낱말이 들어 있기만 하면 맞춤).
  const [found, allGuides, catalog] = await Promise.all([findOrders(name, digits), listProductGuides(true), loadCatalogIndex()]);
  return buildResult(found.orders, found.sales, found.unavailable, channel, allGuides, catalog);
}

export type MemberContact = { name: string; digits: string };

// 회원 주문의 주문자 연락처 중 가장 최근 주문의 것
export function newestContact(contacts: Array<MemberContact & { orderDate: string }>): MemberContact | null {
  const usable = contacts
    .filter((contact) => contact.name.trim() && /^01\d{8,9}$/.test(contact.digits))
    .sort((a, b) => b.orderDate.localeCompare(a.orderDate));
  return usable[0] ? { name: usable[0].name.trim(), digits: usable[0].digits } : null;
}

async function findMemberOrders(memberId: string) {
  const results = await mapLimit(lookupWindows(kstToday()), CAFE24_CONCURRENCY, async ({ from, to }) => {
    try {
      return await searchOrdersByMember(memberId, from, to);
    } catch (error) {
      console.warn("[purchase-lookup] 회원 주문 찾기 실패", error instanceof Error ? error.message : error);
      return undefined;
    }
  });
  return {
    orders: results.flatMap((result) => result?.orders ?? []),
    contacts: results.flatMap((result) => result?.contacts ?? []),
    failed: results.some((result) => !result),
  };
}

// cafe24 서명으로 확인한 로그인 회원 — 최근 3년 자사몰 회원 주문 + 회원 연락처(회원 정보, 없으면 최근 주문의 주문자)로
// 스마트스토어·매장 택배·매장 판매 기록. 연락처는 서버 안에서 찾는 데만 쓰고 돌려주지 않는다.
export async function lookupMemberPurchases(memberId: string, channel = "ownmall"): Promise<PurchaseLookupResult> {
  const [member, profile, allGuides, catalog] = await Promise.all([
    findMemberOrders(memberId),
    getMemberContact(memberId).catch((error) => {
      console.warn("[purchase-lookup] 회원 정보 읽기 실패", error instanceof Error ? error.message : error);
      return null;
    }),
    listProductGuides(true),
    loadCatalogIndex(),
  ]);
  const unavailable = new Set<string>(member.failed ? [MALL_SOURCE] : []);
  let orders = member.orders.filter((order) => !isFullyCanceled(order.status));
  let sales: SalesRecord[] = [];
  const contact = profile ?? newestContact(member.contacts);
  if (contact) {
    try {
      const other = await findOrders(contact.name, contact.digits, { mall: false });
      orders = [...orders, ...other.orders];
      sales = other.sales;
      for (const source of other.unavailable) unavailable.add(source);
    } catch (error) {
      console.warn("[purchase-lookup] 회원 연락처로 다른 판매처 찾기 실패", error instanceof Error ? error.message : error);
      if (isOnlineDataConfigured()) unavailable.add(OTHER_SOURCE);
      if (isSalesRecordConfigured()) unavailable.add(SALES_SOURCE);
    }
  }
  return buildResult(
    orders,
    sales,
    [MALL_SOURCE, OTHER_SOURCE, SALES_SOURCE].filter((source) => unavailable.has(source)),
    channel,
    allGuides,
    catalog,
  );
}
