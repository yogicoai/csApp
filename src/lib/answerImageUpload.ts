// 브라우저에서 답변 사진 한 장 올리기 — 줄여서 보관함(앱 DB)에 넣고 답변에 쓸 줄('사진: 주소')을 받는다.
import { imageFileName, prepareImage } from "@/lib/imagePrep";

// 화면 캡처를 붙여넣으면 이름이 늘 image.png 라서 이름으로 쓰지 않는다.
export function imageDisplayName(fileName: string) {
  const name = fileName.replace(/\.[A-Za-z0-9]{2,5}$/, "").trim();
  return /^(image|photo|blob)$/i.test(name) ? "" : name.slice(0, 80);
}

export async function uploadAnswerImage(file: File) {
  const blob = await prepareImage(file);
  const body = new FormData();
  body.append("file", blob, imageFileName(blob));
  body.append("name", imageDisplayName(file.name));
  const response = await fetch("/api/admin/faq-images", { method: "POST", body });
  const data = (await response.json().catch(() => null)) as { token?: string; line?: string; error?: string } | null;
  if (!response.ok || !data?.line || !data.token) throw new Error(data?.error || "사진을 올리지 못했어요.");
  return { token: data.token, line: data.line };
}
