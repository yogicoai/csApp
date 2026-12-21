// 사진·영상 관리 — 관리 화면(브라우저)과 서버가 함께 쓰는 타입·이름표·쓰는 곳 찾기(DB 를 부르지 않는 순수 함수).

export type MediaKind = "image" | "video";
export type MediaWhere = "faq" | "claim" | "guide" | "snippet" | "leave";
/** live: 고객·상담에 쓰일 수 있는 답변(보관된 FAQ 만 false) — 이런 곳에서 쓰면 지울 수 없다. leave 는 끝나지 않은 휴무의 팝업 이미지. */
export type MediaUse = { where: MediaWhere; title: string; live: boolean };
export type MediaSource = MediaUse & { text: string };
export type MediaItem = {
  kind: MediaKind;
  token: string;
  name: string;
  size: number;
  contentType: string;
  createdAt: string;
  uses: MediaUse[];
};
export type MediaList = { videos: MediaItem[]; images: MediaItem[]; dropbox: boolean };

const IMAGE_TYPE: Record<string, string> = { "image/jpeg": "JPG", "image/png": "PNG", "image/gif": "GIF" };

/** 화면에 보일 이름 — 이름 없이 올린 사진(붙여넣기·예전 사진)은 형식으로 부른다. */
export function mediaName(item: MediaItem) {
  return item.name || (item.kind === "video" ? "이름 없는 영상" : `이름 없는 사진(${IMAGE_TYPE[item.contentType] ?? "이미지"})`);
}

export const MEDIA_WHERE_LABEL: Record<MediaWhere, string> = {
  faq: "FAQ",
  claim: "응대 자산",
  guide: "제품 맞춤 안내",
  snippet: "자주 쓰는 답변",
  leave: "휴무 팝업",
};

const MEDIA_IN_TEXT = /\/api\/(faq-images|answer-videos)\/([A-Za-z0-9_-]{16,64})/g;

/** 답변 글들에서 사진·영상별로 쓰는 곳을 모은다. 키: "image:<토큰>" · "video:<토큰>" */
export function collectMediaUses(sources: MediaSource[]) {
  const uses = new Map<string, MediaUse[]>();
  for (const source of sources) {
    for (const match of source.text.matchAll(MEDIA_IN_TEXT)) {
      const key = `${match[1] === "faq-images" ? "image" : "video"}:${match[2]}`;
      const list = uses.get(key) ?? [];
      if (!list.some((use) => use.where === source.where && use.title === source.title)) {
        list.push({ where: source.where, title: source.title, live: source.live });
      }
      uses.set(key, list);
    }
  }
  return uses;
}
