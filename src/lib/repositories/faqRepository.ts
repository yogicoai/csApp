import { connectDB } from "@/lib/db";
import { Faq } from "@/models/Faq";
import { getSampleFaqs, type FaqItem } from "@/lib/sample-data";
import { inferFaqSubcategory } from "@/lib/faqGrouping";
import { cleanDiscontinuedList } from "@/lib/discontinued";

function toFaqItem(document: {
  _id: unknown;
  category: string;
  subcategory?: string;
  question: string;
  answer: string;
  keywords?: string[];
  status?: "draft" | "published" | "archived";
  updatedAt?: Date;
}): FaqItem {
  const keywords = document.keywords ?? [];

  return {
    id: String(document._id),
    category: document.category,
    subcategory: document.subcategory || inferFaqSubcategory(document.category, document.question, keywords),
    question: document.question,
    answer: document.answer,
    keywords,
    status: document.status,
    updatedAt: document.updatedAt?.toISOString(),
  };
}

// 공개 FAQ는 자주 바뀌지 않으므로 짧게 캐시해 AI 검색마다 DB를 다시 치지 않게 한다.
let publishedCache: { data: FaqItem[]; at: number } | null = null;
const PUBLISHED_TTL_MS = 60_000;

export function invalidatePublishedFaqs() {
  publishedCache = null;
}

// 고객 화면·AI 답변·상담 도우미로 나가는 FAQ — 판매 종료된 제품 이야기는 지운 뒤 돌려준다(원문은 DB 그대로).
export async function getPublishedFaqs(): Promise<FaqItem[]> {
  return cleanDiscontinuedList(await loadPublishedFaqs());
}

async function loadPublishedFaqs(): Promise<FaqItem[]> {
  if (publishedCache && Date.now() - publishedCache.at < PUBLISHED_TTL_MS) {
    return publishedCache.data;
  }

  try {
    await connectDB();
    const docs = await Faq.find({ status: "published" }).sort({ category: 1, question: 1 }).lean();

    const data = docs.map((doc) => toFaqItem(doc as Parameters<typeof toFaqItem>[0]));
    publishedCache = { data, at: Date.now() };
    return data;
  } catch {
    return getSampleFaqs();
  }
}

export async function getAdminFaqs(): Promise<FaqItem[]> {
  try {
    await connectDB();
    const docs = await Faq.find({ status: { $ne: "archived" } }).sort({ updatedAt: -1 }).lean();

    return docs.map((doc) => toFaqItem(doc as Parameters<typeof toFaqItem>[0]));
  } catch {
    return getSampleFaqs();
  }
}

export async function getFaqById(id: string): Promise<FaqItem | null> {
  try {
    await connectDB();
    const doc = await Faq.findOne({ _id: id, status: { $ne: "archived" } }).lean();

    if (doc) {
      return toFaqItem(doc as Parameters<typeof toFaqItem>[0]);
    }

  } catch {
    const sampleFaq = getSampleFaqs().find((faq) => faq.id === id);
    return sampleFaq ?? null;
  }

  return null;
}
