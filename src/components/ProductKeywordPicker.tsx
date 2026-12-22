"use client";

import { AlertTriangle, Plus, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { type KeywordPreview, previewKeyword, searchCatalog, splitKeywords } from "@/lib/productCatalog";
import { type CatalogIndex, squash } from "@/lib/productGrade";

const SHOW_MATCHED = 8;
const SHOW_SIMILAR = 12;

function listText(names: string[], max: number) {
  return names.length > max ? `${names.slice(0, max).join(", ")} 외 ${names.length - max}개` : names.join(", ");
}

// 낱말이 어떻게 맞는지 한 줄 — 조사 없이 써서 받침(팟)에 상관없이 읽히게.
export function keywordModeText(preview: KeywordPreview) {
  const grade = preview.grade ? ` · ${preview.grade} 등급만` : "";
  if (preview.mode === "exact") return `그 제품만${grade}`;
  if (preview.mode === "all") return `‘${preview.word}’ 들어간 제품 모두 ${preview.matched.length}개${grade}`;
  if (preview.mode === "word") return `목록에 없는 낱말 — ‘${preview.word}’ 들어간 제품 모두 ${preview.matched.length}개${grade}`;
  return "판매 기록 제품 이름에 없는 낱말이에요. 철자를 확인해 주세요(이대로 두면 상품명에 이 글자가 그대로 들어 있을 때만 맞아요).";
}

// 제품 맞춤 안내 — '상품명에서 찾을 낱말'을 판매 기록 제품 이름에서 골라 넣고, 낱말마다 실제로 걸리는 제품을 보여 준다.
//  value/onChange: 쉼표로 이은 낱말(입력 칸과 같은 값). 직접 고쳐 써도 된다.
export function ProductKeywordPicker({ index, value, onChange }: { index: CatalogIndex; value: string; onChange: (value: string) => void }) {
  const [query, setQuery] = useState("");
  const keywords = useMemo(() => splitKeywords(value), [value]);
  const previews = useMemo(() => keywords.map((keyword) => previewKeyword(keyword, index)), [keywords, index]);
  const found = useMemo(() => searchCatalog(query, index, query.trim() ? 40 : 18), [query, index]);

  const has = (keyword: string) => keywords.some((item) => squash(item) === squash(keyword));
  const save = (list: string[]) => onChange(list.filter((item, at) => list.findIndex((other) => squash(other) === squash(item)) === at).join(", "));
  const add = (keyword: string) => !has(keyword) && save([...keywords, keyword]);
  const remove = (keyword: string) => save(keywords.filter((item) => item !== keyword));
  const replace = (from: string, to: string) => save(keywords.map((item) => (item === from ? to : item)));

  return (
    <div className="product-picker">
      {previews.length > 0 && (
        <ul className="keyword-preview" aria-label="낱말마다 걸리는 제품">
          {previews.map((preview) => (
            <li key={preview.keyword} className={preview.mode === "none" ? "is-warning" : undefined}>
              <div className="keyword-preview-head">
                <b>{preview.keyword}</b>
                <small>
                  {preview.mode === "none" ? (
                    <>
                      <AlertTriangle size={12} aria-hidden="true" /> 목록에 없음
                    </>
                  ) : (
                    keywordModeText(preview)
                  )}
                </small>
                <button type="button" onClick={() => remove(preview.keyword)} aria-label={`${preview.keyword} 빼기`}>
                  <X size={13} />
                </button>
              </div>
              {preview.mode === "none" ? (
                <p className="keyword-preview-warning">{keywordModeText(preview)}</p>
              ) : (
                <p>걸리는 제품: {listText(preview.matched, SHOW_MATCHED)}</p>
              )}
              {preview.similar.length > 0 && (
                <div className="keyword-preview-similar">
                  <span>이름이 비슷하지만 빠지는 제품 {preview.similar.length}개 — 넣으려면 누르세요</span>
                  <div className="product-chips">
                    {preview.similar.slice(0, SHOW_SIMILAR).map((name) => (
                      <button type="button" key={name} className="product-chip" disabled={has(name)} onClick={() => add(name)}>
                        <Plus size={12} /> {name}
                      </button>
                    ))}
                    {preview.similar.length > SHOW_SIMILAR && <small>외 {preview.similar.length - SHOW_SIMILAR}개</small>}
                    <button type="button" className="product-chip all" onClick={() => replace(preview.keyword, `${preview.word} 전체`)}>
                      ‘{preview.word}’ 들어간 제품 전체로 바꾸기
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="product-picker-find">
        <label className="search-field">
          <Search size={15} aria-hidden="true" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="판매 기록 제품 이름 찾기 (예: 맥스, 스퀴지보)" aria-label="판매 기록 제품 이름 찾기" />
        </label>
        <div className="product-chips">
          {found.groups.map((group) => (
            <button type="button" key={`all-${group.word}`} className="product-chip all" disabled={has(`${group.word} 전체`)} onClick={() => add(`${group.word} 전체`)}>
              <Plus size={12} /> ‘{group.word}’ 들어간 제품 전체 <small>{group.count}개</small>
            </button>
          ))}
          {found.products.map((name) => (
            <button type="button" key={name} className="product-chip" disabled={has(name)} onClick={() => add(name)}>
              <Plus size={12} /> {name}
            </button>
          ))}
          {!found.products.length && !found.groups.length && <small>판매 기록에 이 글자가 들어간 제품이 없어요.</small>}
        </div>
        <small className="form-help">
          {query.trim() ? "누르면 낱말 칸에 들어가요." : "많이 팔린 순이에요. 이름 일부를 넣으면 더 찾아요. 누르면 낱말 칸에 들어가요."}
        </small>
      </div>
    </div>
  );
}
