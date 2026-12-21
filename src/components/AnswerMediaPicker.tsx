"use client";

import { FolderOpen, Images, Loader2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FAQ_IMAGE_PATH, faqImageLine } from "@/lib/answerImages";
import { ANSWER_VIDEO_PATH, answerVideoLine } from "@/lib/answerVideos";
import { shareOrigin } from "@/lib/appUrl";
import { mediaName, type MediaItem, type MediaKind, type MediaList } from "@/lib/mediaUses";

const keyOf = (item: MediaItem) => `${item.kind}:${item.token}`;

/** 보관함 항목 → 답변에 넣을 줄('사진: 주소' · '영상: 주소') */
export function mediaLine(item: MediaItem) {
  const url = `${shareOrigin(window.location.origin)}${item.kind === "video" ? ANSWER_VIDEO_PATH : FAQ_IMAGE_PATH}${item.token}`;
  return item.kind === "video" ? answerVideoLine(url) : faqImageLine(url);
}

// [보관함에서 고르기] — 사진·영상 화면에 올려 둔 것을 답변(여러 개)이나 휴무 팝업(사진 한 장)에 가져다 쓴다.
export function AnswerMediaPicker({
  onPick,
  imagesOnly = false,
  disabled = false,
}: {
  onPick: (items: MediaItem[]) => void;
  imagesOnly?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [media, setMedia] = useState<MediaList | null>(null);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<MediaKind | "">("");
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<MediaItem[]>([]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  async function show() {
    setOpen(true);
    setMedia(null);
    setError("");
    setKind("");
    setSearch("");
    setPicked([]);
    try {
      const response = await fetch("/api/admin/answer-media", { cache: "no-store" });
      if (!response.ok) throw new Error();
      setMedia((await response.json()) as MediaList);
    } catch {
      setError("보관함을 불러오지 못했어요. 닫았다가 다시 열어 주세요.");
    }
  }

  function toggle(item: MediaItem) {
    setPicked((list) => {
      if (list.some((other) => keyOf(other) === keyOf(item))) return list.filter((other) => keyOf(other) !== keyOf(item));
      return imagesOnly ? [item] : [...list, item];
    });
  }

  function finish() {
    onPick(picked);
    setOpen(false);
  }

  const all = media ? [...(imagesOnly ? [] : media.videos), ...media.images] : [];
  const word = search.trim().toLowerCase();
  // 이름뿐 아니라 쓰는 답변 제목으로도 찾는다(이름 없이 올린 예전 사진도 찾을 수 있게).
  const shown = all.filter(
    (item) =>
      (!kind || item.kind === kind) &&
      (!word || [mediaName(item), ...item.uses.map((use) => use.title)].some((text) => text.toLowerCase().includes(word))),
  );

  return (
    <>
      <button type="button" className="media-picker-open" disabled={disabled} onClick={() => void show()}>
        <FolderOpen size={15} /> 보관함에서 고르기
      </button>
      {open &&
        createPortal(
          <div className="modal-backdrop" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label="보관함에서 고르기">
            <div className="modal-card media-picker" onClick={(event) => event.stopPropagation()}>
              <header className="modal-head">
                <div className="modal-title">
                  <Images size={18} />
                  <h3>{imagesOnly ? "보관함에서 사진 고르기" : "보관함에서 고르기"}</h3>
                </div>
                <button type="button" className="modal-close" aria-label="닫기" onClick={() => setOpen(false)}>
                  <X size={18} />
                </button>
              </header>
              <div className="media-picker-filter">
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="이름이나 쓰는 답변 제목으로 찾기" aria-label="보관함 찾기" />
                {!imagesOnly && (
                  <select value={kind} onChange={(event) => setKind(event.target.value as MediaKind | "")} aria-label="종류">
                    <option value="">사진·영상 모두</option>
                    <option value="image">사진만</option>
                    <option value="video">영상만</option>
                  </select>
                )}
              </div>
              <div className="media-picker-body">
                {error ? (
                  <p role="alert">{error}</p>
                ) : !media ? (
                  <p>
                    <Loader2 size={15} className="spin-icon" /> 불러오는 중…
                  </p>
                ) : shown.length === 0 ? (
                  <p>{all.length ? "찾는 이름이 없어요." : "보관함이 비어 있어요. 왼쪽 메뉴 [사진·영상]에서 먼저 올려 주세요."}</p>
                ) : (
                  <ul>
                    {shown.map((item) => {
                      const on = picked.some((other) => keyOf(other) === keyOf(item));
                      return (
                        <li key={keyOf(item)} className={on ? "on" : ""}>
                          {item.kind === "video" ? (
                            <video src={`${ANSWER_VIDEO_PATH}${item.token}`} controls playsInline preload="none" aria-label={mediaName(item)} />
                          ) : (
                            // eslint-disable-next-line @next/next/no-img-element -- 앱 DB 사진 주소를 그대로 보여 주는 작은 미리 보기
                            <img src={`${FAQ_IMAGE_PATH}${item.token}`} alt="" loading="lazy" onClick={() => toggle(item)} />
                          )}
                          <label>
                            <input type="checkbox" checked={on} onChange={() => toggle(item)} />
                            <span>
                              {item.kind === "video" ? "영상" : "사진"} · {mediaName(item)}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <footer className="media-picker-foot">
                <span>{imagesOnly ? "한 장만 고를 수 있어요." : "고른 순서대로 들어가요."}</span>
                <button type="button" disabled={!picked.length} onClick={finish}>
                  {picked.length ? `${picked.length}개 넣기` : "넣기"}
                </button>
              </footer>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
