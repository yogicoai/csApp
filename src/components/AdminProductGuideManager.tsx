"use client";

import { ImagePlus, Loader2, PackageSearch, Pencil, Plus, Trash2 } from "lucide-react";
import { type DiscontinuedItem, mentionsDiscontinued } from "@/lib/discontinued";
import { useMemo, useRef, useState } from "react";
import { AnswerMediaPicker, mediaLine } from "@/components/AnswerMediaPicker";
import { AnswerVideoButton, useAnswerVideoUpload } from "@/components/AnswerVideoUpload";
import { ProductGuideHelp } from "@/components/ProductGuideHelp";
import { ProductKeywordPicker } from "@/components/ProductKeywordPicker";
import { RichAnswer } from "@/components/RichAnswer";
import { uploadAnswerImage } from "@/lib/answerImageUpload";
import { imageFilesOf } from "@/lib/imagePrep";
import { catalogIndex, productLabelsIn } from "@/lib/productCatalog";
import {
  GUIDE_GRADE_LABEL,
  GUIDE_GRADES,
  type GuideGrade,
  guideMatches,
  monthsBetween,
  periodLabel,
  productGrade,
  writtenGrade,
} from "@/lib/productGrade";
import type { GuideExample } from "@/lib/productGuideExamples";

export type GuideRow = {
  id: string;
  title: string;
  keywords: string[];
  grade: string;
  minMonths: number;
  maxMonths: number;
  answer: string;
  order: number;
  active: boolean;
  updatedAt: string;
};

type Form = {
  id: string;
  title: string;
  keywords: string;
  grade: GuideGrade;
  minMonths: string;
  maxMonths: string;
  answer: string;
  order: string;
  active: boolean;
};
const EMPTY: Form = { id: "", title: "", keywords: "", grade: "", minMonths: "", maxMonths: "", answer: "", order: "0", active: true };

const NO_CATALOG: string[] = [];

const gradeLabel = (grade: string) => (grade === "none" ? "스탠다드" : (GUIDE_GRADE_LABEL[grade as GuideGrade] ?? grade));

// 브라우저 기준 오늘(YYYY-MM-DD) — 미리 맞춰 보기에서 '구매 후 몇 개월'을 셀 때만 쓴다.
function todayDay() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

// 내 제품 맞춤 안내 — CS 가 '제품·등급별 추천 표'를 채운다.
// 고객이 이름+번호로 찾은 구매 제품의 상품명·옵션에 낱말이 맞으면 그 안내가 보인다.
//  catalog: 판매 기록 제품 이름(많이 팔린 순) — 낱말을 골라 넣고, 낱말마다 걸리는 제품을 미리 본다. 비면 직접 입력만.
export function AdminProductGuideManager({
  initialGuides,
  discontinued = [],
  catalog = NO_CATALOG,
}: {
  initialGuides: GuideRow[];
  // 서버에서 정한 판매 종료 목록 — 그날부터 등급 선택지에서 숨긴다(브라우저 날짜와 어긋나지 않게).
  discontinued?: DiscontinuedItem[];
  catalog?: string[];
}) {
  const index = useMemo(() => catalogIndex(catalog), [catalog]);
  const [guides, setGuides] = useState(initialGuides);
  const [form, setForm] = useState<Form>(EMPTY);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [testText, setTestText] = useState("");
  const [testMonth, setTestMonth] = useState(""); // 미리 맞춰 보기의 구매 연월(YYYY-MM) — 비우면 기간 조건은 보지 않는다
  const fileRef = useRef<HTMLInputElement>(null);
  function appendLines(lines: string[]) {
    setForm((current) => ({ ...current, answer: `${current.answer.replace(/\s+$/, "")}${current.answer.trim() ? "\n" : ""}${lines.join("\n")}` }));
  }
  // 안내 글에 영상 넣기 — 드롭박스 '셀프가이드 영상' 폴더에 올리고 '영상: 주소' 줄을 글 끝에 붙인다.
  const answerVideo = useAnswerVideoUpload((line) => {
    appendLines([line]);
    setMessage("영상을 넣었어요. 저장을 눌러야 고객 화면에 보여요.");
  }, setMessage);

  const sorted = [...guides].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  const testWritten = writtenGrade(testText);
  const testGrade = productGrade(testText);
  const testMonths = testText.trim() && testMonth ? monthsBetween(`${testMonth}-01`, todayDay()) : undefined;
  const testHits = testText.trim() ? sorted.filter((guide) => guide.active && guideMatches(guide, testText, testGrade, testMonths, index)) : [];
  const testProducts = index && testText.trim() ? productLabelsIn(testText, index) : [];
  const hasPeriodGuide = sorted.some((guide) => guide.active && (guide.minMonths || guide.maxMonths));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const minMonths = Number(form.minMonths) || 0;
    const maxMonths = Number(form.maxMonths) || 0;
    if (minMonths && maxMonths && maxMonths <= minMonths) {
      setMessage("구매 후 기간은 ‘이상’보다 ‘미만’ 개월 수가 커야 해요.");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(form.id ? `/api/admin/product-guides/${form.id}` : "/api/admin/product-guides", {
        method: form.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title,
          keywords: form.keywords,
          grade: form.grade,
          minMonths,
          maxMonths,
          answer: form.answer,
          order: Number(form.order) || 0,
          active: form.active,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "저장하지 못했어요.");
      setGuides((list) => [...list.filter((guide) => guide.id !== body.guide.id), body.guide]);
      setForm(EMPTY);
      setMessage(form.id ? "수정했어요. 고객 화면에 바로 반영돼요." : "안내를 추가했어요.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "저장하지 못했어요.");
    } finally {
      setSaving(false);
    }
  }

  // 사용방법 팝업의 예제를 입력 칸에 채운다 — ○○ 가 고객에게 보이지 않게 '보이기'는 끈다.
  function fillExample(example: GuideExample) {
    const writing = form.id || form.title.trim() || form.keywords.trim() || form.answer.trim();
    if (writing && !window.confirm("지금 쓰던 내용을 지우고 예제로 채울까요?")) return false;
    setForm({ ...EMPTY, ...example, active: false });
    setMessage("예제를 채웠어요. ○○를 실제 상품 주소로 바꾸고 내용을 확인한 뒤, ‘고객 화면에 보이기’를 켜고 저장해 주세요.");
    return true;
  }

  async function remove(guide: GuideRow) {
    if (!window.confirm(`'${guide.title}' 안내를 지울까요?`)) return;
    const response = await fetch(`/api/admin/product-guides/${guide.id}`, { method: "DELETE" });
    if (response.ok) {
      setGuides((list) => list.filter((item) => item.id !== guide.id));
      if (form.id === guide.id) setForm(EMPTY);
    } else setMessage("지우지 못했어요.");
  }

  async function addImages(list: FileList | File[] | null) {
    const files = imageFilesOf(list);
    if (!files.length) return;
    setUploading(files.length);
    const lines: string[] = [];
    try {
      for (const file of files) {
        lines.push((await uploadAnswerImage(file)).line);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "사진을 올리지 못했어요.");
    } finally {
      if (lines.length) {
        appendLines(lines);
        setMessage(`사진 ${lines.length}장을 넣었어요. 저장을 눌러야 고객 화면에 보여요.`);
      }
      setUploading(0);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <>
    <div className="help-popup-bar">
      <ProductGuideHelp onUse={fillExample} />
    </div>
    <section className="faq-admin-layout">
      <div className="admin-panel">
        <div className="panel-title">
          <Pencil size={20} />
          <h2>{form.id ? "안내 수정" : "안내 추가"}</h2>
        </div>
        <form className="faq-form" onSubmit={save}>
          <label>
            제목 (고객에게 보이는 제목)
            <input value={form.title} maxLength={80} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="예: 맥스 스탠다드 — 리필비즈·커버 안내" />
          </label>
          <div className="keyword-field">
            <label>
              상품명에서 찾을 낱말 (쉼표로 구분)
              <input value={form.keywords} onChange={(event) => setForm({ ...form, keywords: event.target.value })} placeholder="예: 맥스, 미디" />
            </label>
            {index ? (
              <ProductKeywordPicker index={index} value={form.keywords} onChange={(keywords) => setForm((current) => ({ ...current, keywords }))} />
            ) : (
              <span className="form-help">판매 기록 제품 이름 목록을 불러오지 못했어요. 낱말을 직접 적어 주세요 — 지금은 상품명에 들어 있기만 하면 맞아요.</span>
            )}
            <span className="form-help">
              낱말 중 하나라도 구매한 상품명·옵션에 맞으면 보여요. 목록에 있는 제품 이름(예: 맥스)은 <b>그 제품에만</b> 맞아요 — 롤 맥스·맥스 커버처럼 다른
              제품 이름 안에 든 경우는 빠져요. 이름이 들어간 제품 모두에 보이려면 &lsquo;맥스 전체&rsquo;처럼 적어 주세요. 띄어쓰기·대소문자는 무시해요.
            </span>
          </div>
          <label>
            등급
            <select value={form.grade} onChange={(event) => setForm({ ...form, grade: event.target.value as GuideGrade })}>
              {GUIDE_GRADES.filter((grade) => grade === form.grade || !mentionsDiscontinued(grade, discontinued)).map((grade) => (
                <option key={grade} value={grade}>
                  {GUIDE_GRADE_LABEL[grade]}
                </option>
              ))}
            </select>
            <span className="form-help">
              등급은 상품명에 적힌 &lsquo;스탠다드·프리미엄·프리미엄 플러스&rsquo;로 읽고, 적혀 있지 않으면 스탠다드로 봐요. 스퀴지보·메이트(롤 메이트
              제외)·커버·케어서비스는 등급을 보지 않아서, 등급을 고른 안내는 이 제품들에 안 보여요.
            </span>
          </label>
          <div className="period-field">
            <span>구매 후 기간 (비우면 상관없음)</span>
            <div className="period-row">
              <label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={form.minMonths}
                  onChange={(event) => setForm({ ...form, minMonths: event.target.value })}
                  aria-label="구매 후 몇 개월 이상"
                />
                개월 이상
              </label>
              <label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={form.maxMonths}
                  onChange={(event) => setForm({ ...form, maxMonths: event.target.value })}
                  aria-label="구매 후 몇 개월 미만"
                />
                개월 미만
              </label>
            </div>
            <span className="form-help">
              구매일부터 꽉 찬 개월 수로 봐요. 예: 리필비즈 안내는 &lsquo;24개월 이상&rsquo;, 보증 기간 안내는 &lsquo;12개월 미만&rsquo;.
            </span>
          </div>
          <label>
            안내 글
            <textarea
              rows={9}
              value={form.answer}
              onChange={(event) => setForm({ ...form, answer: event.target.value })}
              onPaste={(event) => {
                const files = imageFilesOf(event.clipboardData.files);
                if (files.length && !event.clipboardData.getData("text/plain")) {
                  event.preventDefault();
                  void addImages(files);
                }
              }}
              placeholder={"맞는 리필비즈·커버, 관리 방법, 상품 링크를 적어 주세요.\n[동영상 넣기]로 올린 영상이나 유튜브 주소는 바로 재생돼요."}
            />
          </label>
          <div className="faq-answer-images">
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/gif" multiple hidden onChange={(event) => void addImages(event.target.files)} />
            <div className="faq-answer-buttons">
              <AnswerMediaPicker
                onPick={(items) => {
                  appendLines(items.map(mediaLine));
                  setMessage(`보관함에서 ${items.length}개를 넣었어요. 저장을 눌러야 고객 화면에 보여요.`);
                }}
              />
              <button type="button" disabled={uploading > 0} onClick={() => fileRef.current?.click()}>
                {uploading ? <Loader2 size={15} className="spin-icon" /> : <ImagePlus size={15} />}
                {uploading ? `사진 올리는 중… (${uploading}장)` : "사진 넣기"}
              </button>
              <AnswerVideoButton progress={answerVideo.progress} onPick={(file) => void answerVideo.upload(file)} />
            </div>
            <span className="form-help">
              [사진·영상] 메뉴에 올려 둔 것은 [보관함에서 고르기]로 가져와요. 사진은 붙여넣기도 돼요. 동영상은 [동영상 넣기]로 MP4·MOV(150MB까지)를 올리거나, 유튜브에 <strong>일부 공개</strong>로 올리고(비공개는
              고객에게 안 보여요) 주소를 넣어 주세요. 공유 버튼 주소·Shorts 주소도 돼요.
            </span>
          </div>
          {form.answer.trim() && (
            <div className="faq-answer-preview">
              <span>고객 화면 미리 보기</span>
              <RichAnswer text={form.answer} />
            </div>
          )}
          <label>
            순서 (작을수록 위)
            <input type="number" min={0} max={9999} value={form.order} onChange={(event) => setForm({ ...form, order: event.target.value })} />
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} />
            고객 화면에 보이기
          </label>
          <div className="form-actions">
            <button type="submit" disabled={saving}>
              <Plus size={17} />
              {form.id ? "수정 저장" : "안내 추가"}
            </button>
            {form.id && (
              <button type="button" onClick={() => setForm(EMPTY)}>
                취소
              </button>
            )}
          </div>
          {message && <p className="form-message">{message}</p>}
        </form>
      </div>

      <div className="admin-panel">
        <div className="panel-title">
          <PackageSearch size={20} />
          <h2>추천 표 ({guides.length})</h2>
        </div>
        <label className="product-guide-test">
          상품명으로 미리 맞춰 보기
          <input value={testText} onChange={(event) => setTestText(event.target.value)} placeholder="예: 요기보 맥스 스탠다드 (커버 색상: 그레이)" />
          <input
            type="month"
            value={testMonth}
            onChange={(event) => setTestMonth(event.target.value)}
            aria-label="구매 연월(기간 조건 확인용)"
          />
          {testText.trim() && (
            <span className="form-help">
              {testProducts.length > 0 && `읽은 제품: ${testProducts.join(", ")} · `}
              읽은 등급:{" "}
              {testWritten ||
                (testGrade ? "스탠다드(상품명에 등급이 없어 스탠다드로 봄)" : "없음(스퀴지보·메이트·커버 같은 제품은 등급을 보지 않음)")}
              {testMonths !== undefined && ` · 구매 후 ${testMonths}개월`} ·{" "}
              {testHits.length ? `보일 안내: ${testHits.map((guide) => guide.title).join(", ")}` : "맞는 안내가 없어요."}
              {testMonths === undefined && hasPeriodGuide && " (구매 연월을 넣으면 구매 후 기간 조건까지 맞춰 봐요)"}
            </span>
          )}
        </label>
        {sorted.length ? (
          <ul className="product-guide-list">
            {sorted.map((guide) => (
              <li key={guide.id} className={guide.active ? "" : "inactive"}>
                <div>
                  <b>{guide.title}</b>
                  <small>
                    낱말: {guide.keywords.join(", ")} · {gradeLabel(guide.grade)}
                    {periodLabel(guide) && ` · ${periodLabel(guide)}`}
                    {!guide.active && " · 숨김"}
                  </small>
                </div>
                <button type="button" onClick={() => setForm({
                      id: guide.id,
                      title: guide.title,
                      keywords: guide.keywords.join(", "),
                      grade:
                        guide.grade === "none"
                          ? "스탠다드"
                          : (GUIDE_GRADES as readonly string[]).includes(guide.grade)
                            ? (guide.grade as GuideGrade)
                            : "",
                      minMonths: guide.minMonths ? String(guide.minMonths) : "",
                      maxMonths: guide.maxMonths ? String(guide.maxMonths) : "",
                      answer: guide.answer,
                      order: String(guide.order),
                      active: guide.active,
                    })}>
                  <Pencil size={14} /> 수정
                </button>
                <button type="button" onClick={() => void remove(guide)} aria-label={`${guide.title} 지우기`}>
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="form-help">아직 안내가 없어요. 위쪽 [사용방법 · 예제 보기]에서 예제를 골라 시작해 보세요.</p>
        )}
      </div>
    </section>
    </>
  );
}
