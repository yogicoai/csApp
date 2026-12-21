"use client";

import { Copy, Film, ImageIcon, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { FAQ_IMAGE_PATH, faqImageLine } from "@/lib/answerImages";
import { shareOrigin } from "@/lib/appUrl";
import { ANSWER_VIDEO_PATH, answerVideoLine } from "@/lib/answerVideos";
import { MEDIA_WHERE_LABEL, type MediaItem, type MediaKind, type MediaList } from "@/lib/mediaUses";

// 사진·영상 관리 — 답변에 넣은 사진(앱 DB)·영상(드롭박스 '셀프가이드 영상')을 한곳에서 보고, 안 쓰는 것을 지운다.
const KIND_PATH: Record<MediaKind, string> = { image: FAQ_IMAGE_PATH, video: ANSWER_VIDEO_PATH };
const KIND_API: Record<MediaKind, string> = { image: "images", video: "videos" };
const IMAGE_TYPE: Record<string, string> = { "image/jpeg": "JPG", "image/png": "PNG", "image/gif": "GIF" };

// 한국 시간 "2026.12.17 14:05" — 서버·브라우저 모두 같은 글자가 나오게 직접 만든다.
function kstLabel(iso: string) {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "";
  const kst = new Date(time + 9 * 60 * 60 * 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${kst.getUTCFullYear()}.${two(kst.getUTCMonth() + 1)}.${two(kst.getUTCDate())} ${two(kst.getUTCHours())}:${two(kst.getUTCMinutes())}`;
}

function sizeLabel(bytes: number) {
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)}MB` : `${Math.max(1, Math.round(bytes / 1000))}KB`;
}

const keyOf = (item: MediaItem) => `${item.kind}:${item.token}`;
const isLocked = (item: MediaItem) => item.uses.some((use) => use.live);

export function AdminAnswerMedia({ initial }: { initial: MediaList }) {
  const [media, setMedia] = useState(initial);
  const [unusedOnly, setUnusedOnly] = useState(false);
  const [deleting, setDeleting] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const unusedCount = [...media.videos, ...media.images].filter((item) => item.uses.length === 0).length;
  const visible = (items: MediaItem[]) => (unusedOnly ? items.filter((item) => item.uses.length === 0) : items);

  async function reload() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/answer-media", { cache: "no-store" });
      if (!response.ok) throw new Error();
      setMedia((await response.json()) as MediaList);
    } catch {
      setMessage("목록을 다시 불러오지 못했어요. 잠시 후 다시 해 주세요.");
    } finally {
      setLoading(false);
    }
  }

  async function copyLine(item: MediaItem) {
    const url = `${shareOrigin(window.location.origin)}${KIND_PATH[item.kind]}${item.token}`;
    const line = item.kind === "video" ? answerVideoLine(url) : faqImageLine(url);
    try {
      await navigator.clipboard.writeText(line);
      setMessage(`복사했어요. 답변 칸에 붙여 넣으면 그 자리에 ${item.kind === "video" ? "영상" : "사진"}이 보여요: ${line}`);
    } catch {
      setMessage(`복사가 안 됐어요. 이 줄을 직접 복사해 주세요: ${line}`);
    }
  }

  async function remove(item: MediaItem) {
    const archived = item.uses.map((use) => `${MEDIA_WHERE_LABEL[use.where]} ‘${use.title}’`).join(", ");
    const warning = archived ? `\n보관된 ${archived}에서 쓰고 있어요. 다시 꺼내면 그 자리가 비어 보여요.` : "";
    const question =
      item.kind === "video"
        ? `이 영상을 지울까요?\n드롭박스 ‘셀프가이드 영상’ 폴더에서도 지워져요(드롭박스 ‘삭제된 파일’에서 되살릴 수 있어요).${warning}`
        : `이 사진을 지울까요?\n지운 사진은 되살릴 수 없어요.${warning}`;
    if (!window.confirm(question)) return;
    setDeleting(keyOf(item));
    setMessage("");
    try {
      const response = await fetch(`/api/admin/answer-media/${KIND_API[item.kind]}/${encodeURIComponent(item.token)}`, { method: "DELETE" });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setMessage(body.error || "지우지 못했어요.");
        if (response.status === 409 || response.status === 404) await reload(); // 그새 쓰는 곳이 생겼거나 이미 지워짐
        return;
      }
      setMedia((current) => ({
        ...current,
        videos: current.videos.filter((other) => keyOf(other) !== keyOf(item)),
        images: current.images.filter((other) => keyOf(other) !== keyOf(item)),
      }));
      setMessage(item.kind === "video" ? "영상을 지웠어요." : "사진을 지웠어요.");
    } catch {
      setMessage("지우지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.");
    } finally {
      setDeleting("");
    }
  }

  function rows(items: MediaItem[], empty: string) {
    const shown = visible(items);
    if (!shown.length) return <p className="form-help">{unusedOnly ? "안 쓰는 항목이 없어요." : empty}</p>;
    return (
      <ul className="answer-media-list">
        {shown.map((item) => {
          const src = `${KIND_PATH[item.kind]}${item.token}`;
          const locked = isLocked(item);
          return (
            <li key={keyOf(item)} className={item.uses.length ? "" : "unused"}>
              <div className="answer-media-thumb">
                {item.kind === "video" ? (
                  // 누를 때만 드롭박스 재생 주소를 받는다(목록을 열 때 영상을 미리 받지 않음).
                  <video src={src} controls playsInline preload="none" aria-label={item.name || "영상"} />
                ) : (
                  <a href={src} target="_blank" rel="noreferrer" aria-label="사진 크게 보기">
                    {/* eslint-disable-next-line @next/next/no-img-element -- 앱 DB 사진 주소를 그대로 보여 주는 작은 미리 보기 */}
                    <img src={src} alt="" loading="lazy" />
                  </a>
                )}
              </div>
              <div className="answer-media-info">
                <b>{item.kind === "video" ? item.name || "영상" : `사진 · ${IMAGE_TYPE[item.contentType] ?? "이미지"}`}</b>
                <small>
                  {sizeLabel(item.size)} · {kstLabel(item.createdAt)} 올림
                </small>
                <div className="answer-media-uses">
                  {item.uses.length ? (
                    item.uses.map((use) => (
                      <span key={`${use.where}:${use.title}`} className={use.live ? "" : "archived"}>
                        {MEDIA_WHERE_LABEL[use.where]} · {use.title}
                        {use.live ? "" : " (보관됨)"}
                      </span>
                    ))
                  ) : (
                    <span className="none">안 쓰는 중</span>
                  )}
                </div>
              </div>
              <div className="answer-media-actions">
                <button type="button" onClick={() => void copyLine(item)}>
                  <Copy size={14} /> 줄 복사
                </button>
                <button
                  type="button"
                  disabled={locked || deleting !== ""}
                  title={locked ? "쓰는 곳(답변의 줄, 연차 관리의 휴무 팝업)에서 먼저 빼야 지울 수 있어요." : undefined}
                  onClick={() => void remove(item)}
                >
                  {deleting === keyOf(item) ? <Loader2 size={14} className="spin-icon" /> : <Trash2 size={14} />} 지우기
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <section className="answer-media">
      <div className="answer-media-toolbar">
        <p>
          영상 {media.videos.length}개 · 사진 {media.images.length}장 · 안 쓰는 것 {unusedCount}개
        </p>
        <label>
          <input type="checkbox" checked={unusedOnly} onChange={(event) => setUnusedOnly(event.target.checked)} />
          안 쓰는 것만 보기
        </label>
        <button type="button" disabled={loading} onClick={() => void reload()}>
          {loading ? <Loader2 size={14} className="spin-icon" /> : <RefreshCw size={14} />} 새로 고침
        </button>
      </div>
      {message && (
        <p className="form-message answer-media-message" role="status">
          {message}
        </p>
      )}
      <div className="admin-panel">
        <div className="panel-title">
          <Film size={20} />
          <h2>영상 ({media.videos.length})</h2>
        </div>
        {!media.dropbox && (
          <p className="form-help">이 서버에는 드롭박스 연결 설정(DROPBOX_*)이 없어 영상을 올리거나 재생할 수 없어요.</p>
        )}
        {rows(media.videos, "아직 올린 영상이 없어요. FAQ 관리·제품 맞춤 안내의 [동영상 넣기]로 올려 주세요.")}
      </div>
      <div className="admin-panel">
        <div className="panel-title">
          <ImageIcon size={20} />
          <h2>사진 ({media.images.length})</h2>
        </div>
        {rows(media.images, "아직 올린 사진이 없어요. FAQ 관리·제품 맞춤 안내의 [사진 넣기]로 올려 주세요.")}
      </div>
    </section>
  );
}
