// 브라우저에서 올릴 사진을 준비한다 — 실시간 상담 사진 보내기·FAQ 답변 사진 넣기가 같이 쓴다.
// 화면에서 줄여 올린다 — 긴 변 1600px. 이미 작고 가벼운 JPG·PNG 는 그대로(화면 캡처 글씨가 뭉개지지 않게).
import { LIVE_CHAT_IMAGE_MAX_BYTES } from "@/lib/liveChatOptions";

export const IMAGE_MAX_SIDE = 1600;
export const IMAGE_KEEP_BYTES = 1_500_000;

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

// 고른 파일 → 올릴 사진(JPG·PNG·GIF). 안 되면 사람이 읽을 문장을 던진다.
export async function prepareImage(file: File): Promise<Blob> {
  if (file.type === "image/gif") {
    if (file.size > LIVE_CHAT_IMAGE_MAX_BYTES) throw new Error(`GIF 가 너무 커요(${(LIVE_CHAT_IMAGE_MAX_BYTES / 1_000_000).toFixed(1)}MB까지).`);
    return file;
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`${file.name || "이 파일"}은(는) 열 수 없는 사진이에요. JPG·PNG 로 저장해 다시 올려 주세요.`);
  }
  try {
    const { width, height } = bitmap;
    const plain = file.type === "image/jpeg" || file.type === "image/png";
    if (plain && file.size <= IMAGE_KEEP_BYTES && Math.max(width, height) <= IMAGE_MAX_SIDE) return file;
    const scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("사진을 줄이지 못했어요. 다시 시도해 주세요.");
    // PNG 화면 캡처는 PNG 로 두고, 너무 크면 JPG 로. JPG 로 바꿀 때 투명한 부분은 흰색으로.
    if (file.type === "image/png") {
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const png = await canvasBlob(canvas, "image/png");
      if (png && png.size <= IMAGE_KEEP_BYTES) return png;
    }
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const jpeg = await canvasBlob(canvas, "image/jpeg", 0.86);
    if (!jpeg) throw new Error("사진을 줄이지 못했어요. 다시 시도해 주세요.");
    if (jpeg.size > LIVE_CHAT_IMAGE_MAX_BYTES) throw new Error("사진이 너무 커요. 더 작은 사진으로 올려 주세요.");
    return jpeg;
  } finally {
    bitmap.close();
  }
}

export function imageFilesOf(list: FileList | File[] | null | undefined) {
  return Array.from(list ?? []).filter((file) => file.type.startsWith("image/"));
}

export function imageFileName(blob: Blob) {
  return `photo.${blob.type === "image/png" ? "png" : blob.type === "image/gif" ? "gif" : "jpg"}`;
}
