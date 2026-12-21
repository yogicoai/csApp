// 매장·기타 판매처 구매 기록 — admichat(정품 인증 서버)이 이카운트 판매현황을 매일 올리는 erp_sales 와
// 정품 인증 기록 warranties 를 '읽기만' 한다(서버 전용).
//  같은 DB 를 cafe24 토큰 연결(CAFE24_TOKEN_MONGODB_URI · CAFE24_TOKEN_DB_NAME)이 이미 쓰고 있어 그 연결을 그대로 쓴다.
//  erp_sales 한 줄: saleDateStr(YYYY-MM-DD) · channel(거래처명, 홈페이지·스마트스토어·백화점 매장 등) ·
//                   productName("한글 / ENGLISH") · spec(규격) · customerName · phone(숫자만) · rowHash(정품 인증과 잇는 키)
import { connectTokenDB } from "@/lib/cafe24/tokenDb";
import { squash } from "@/lib/productGrade";

export type SalesRecord = {
  rowHash: string;
  day: string; // 판매일 YYYY-MM-DD
  channel: string; // 거래처명 그대로
  productName: string;
  spec: string;
  certified: boolean; // 정품 인증한 줄
};

const SALE_LIMIT = 300;

export function isSalesRecordConfigured() {
  return Boolean(process.env.CAFE24_TOKEN_MONGODB_URI);
}

// 매장에서 적은 고객명에는 "홍길동(배송)" 같은 괄호 덧붙임이 있을 수 있어 괄호 안은 빼고 비교한다.
export function salesNameMatches(customerName: unknown, name: string) {
  const want = squash(name);
  const have = squash(String(customerName ?? "").replace(/[(（[][^)）\]]*[)）\]]/g, ""));
  return Boolean(want) && have === want;
}

export type SalesRow = { rowHash?: unknown; saleDateStr?: unknown; channel?: unknown; productName?: unknown; spec?: unknown; customerName?: unknown };
// 정품 인증 기록 한 건 — customerName 은 인증한 cafe24 회원 이름이다(판매 기록의 고객명과 다를 수 있다).
export type WarrantyRow = { rowHash?: unknown; customerName?: unknown };

// 같은 번호의 판매 줄 중 이 고객 것만 고른다 — 판매 기록 고객명이 같은 줄, 또는 이 이름의 회원이 정품 인증한 줄.
//  매장·홈쇼핑에서 가족 이름 등으로 적혔어도 본인이 정품 인증했으면 본인 제품으로 본다.
//  (정품 인증은 회원 휴대폰 = 판매 기록 번호일 때만 되므로, 번호가 같은 줄 안에서만 회원 이름을 본다.)
export function pickOwnSales(rows: SalesRow[], warranties: WarrantyRow[], name: string): SalesRecord[] {
  const certified = new Set<string>();
  const certifiedByName = new Set<string>();
  for (const warranty of warranties) {
    const hash = String(warranty.rowHash ?? "");
    if (!hash) continue;
    certified.add(hash);
    if (salesNameMatches(warranty.customerName, name)) certifiedByName.add(hash);
  }
  return rows
    .filter((row) => salesNameMatches(row.customerName, name) || certifiedByName.has(String(row.rowHash ?? "")))
    .map((row) => {
      const rowHash = String(row.rowHash ?? "");
      return {
        rowHash,
        day: String(row.saleDateStr ?? ""),
        channel: String(row.channel ?? ""),
        productName: String(row.productName ?? ""),
        spec: String(row.spec ?? ""),
        certified: certified.has(rowHash),
      };
    });
}

// 번호가 같은 판매 줄을 판매일 fromDay 부터 찾고, 이 고객 것만 돌려준다(pickOwnSales). 정품 인증 여부를 붙인다.
export async function findSalesRecords(name: string, digits: string, fromDay: string): Promise<SalesRecord[]> {
  const connection = await connectTokenDB();
  const db = connection.db;
  if (!db) throw new Error("판매 기록 DB 에 연결하지 못했어요.");
  const rows = await db
    .collection<SalesRow>("erp_sales")
    .find(
      { phone: digits, saleDateStr: { $gte: fromDay } },
      { projection: { _id: 0, rowHash: 1, saleDateStr: 1, channel: 1, productName: 1, spec: 1, customerName: 1 } },
    )
    .sort({ saleDate: -1 })
    .limit(SALE_LIMIT)
    .toArray();
  const hashes = rows.map((row) => String(row.rowHash ?? "")).filter(Boolean);
  if (!hashes.length) return [];
  const warranties = await db
    .collection<WarrantyRow>("warranties")
    .find({ rowHash: { $in: hashes } }, { projection: { _id: 0, rowHash: 1, customerName: 1 } })
    .toArray();
  return pickOwnSales(rows, warranties, name);
}
