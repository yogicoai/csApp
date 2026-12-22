// 제품 이름 목록 읽기(서버 전용) — 판매 기록(erp_sales)의 최근 3년 품목명별 건수로 기본 이름 목록을 만든다(productCatalog.ts).
//  admichat 판매 기록 DB 를 '읽기만' 한다(admichatSales.ts 와 같은 연결, 고객 정보 칸은 읽지 않음).
//  6시간 동안 기억한다. 못 읽으면 빈 목록 — 그러면 낱말은 예전처럼 상품명에 들어 있기만 하면 맞는다.
import { isSalesRecordConfigured } from "@/lib/admichatSales";
import { connectTokenDB } from "@/lib/cafe24/tokenDb";
import { kstToday, shiftDay } from "@/lib/liveChatHours";
import { buildCatalog, catalogIndex } from "@/lib/productCatalog";
import type { CatalogIndex } from "@/lib/productGrade";

const KEEP_MS = 6 * 60 * 60 * 1000;
const RETRY_MS = 5 * 60 * 1000; // 못 읽었을 때 다시 읽어 보기까지
const TIMEOUT_MS = 8000;
const YEARS = 3;

type Held = { at: number; labels: string[]; index: CatalogIndex | null };
const holder = globalThis as typeof globalThis & { productCatalog?: Held; productCatalogLoading?: Promise<Held> };

async function readLabels(): Promise<string[]> {
  const connection = await connectTokenDB();
  const db = connection.db;
  if (!db) throw new Error("판매 기록 DB 에 연결하지 못했어요.");
  const rows = await db
    .collection("erp_sales")
    .aggregate<{ _id: unknown; n: number }>(
      [{ $match: { saleDateStr: { $gte: shiftDay(kstToday(), -365 * YEARS) } } }, { $group: { _id: "$productName", n: { $sum: 1 } } }],
      { maxTimeMS: TIMEOUT_MS },
    )
    .toArray();
  return buildCatalog(rows.map((row) => ({ name: String(row._id ?? ""), count: Number(row.n) || 0 })));
}

function withTimeout<T>(promise: Promise<T>, ms: number) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("제품 이름 목록을 읽는 데 너무 오래 걸려요.")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function load(): Promise<Held> {
  if (!isSalesRecordConfigured()) return { at: Date.now(), labels: [], index: null };
  const held = holder.productCatalog;
  if (held && Date.now() - held.at < KEEP_MS) return held;
  holder.productCatalogLoading ??= withTimeout(readLabels(), TIMEOUT_MS)
    .then((labels) => (holder.productCatalog = { at: Date.now(), labels, index: catalogIndex(labels) }))
    .catch((error) => {
      console.warn("[product-catalog] 제품 이름 목록 읽기 실패", error instanceof Error ? error.message : error);
      // 전에 읽은 목록이 있으면 그대로 쓰고, 잠시 뒤 다시 읽어 본다.
      return (holder.productCatalog = { at: Date.now() - KEEP_MS + RETRY_MS, labels: held?.labels ?? [], index: held?.index ?? null });
    })
    .finally(() => {
      holder.productCatalogLoading = undefined;
    });
  return holder.productCatalogLoading;
}

// 관리 화면에 넘길 이름 목록(많이 팔린 순). 못 읽으면 [].
export async function loadProductCatalog(): Promise<string[]> {
  return (await load()).labels;
}

// 맞추기용 목록 — 못 읽으면 null(예전 방식으로 맞춤).
export async function loadCatalogIndex(): Promise<CatalogIndex | null> {
  return (await load()).index;
}
