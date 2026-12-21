// 답변에 올릴 영상 파일 확인(브라우저·서버 공용) — 고객 휴대폰·PC 어디서나 재생되는 MP4(H.264)만 받는다.
//  · 크기: 브라우저가 드롭박스 임시 업로드 주소로 한 번에 올리므로 드롭박스 한 번 올리기 한도(150MB)까지.
//  · 코덱: 아이폰 기본 설정('높은 효율성')은 HEVC 라 일부 PC·브라우저에서 재생되지 않아 받지 않는다.
//    MP4·MOV 상자(box) 구조에서 moov 상자만 찾아 읽으므로 큰 파일도 전체를 읽지 않는다.
export const ANSWER_VIDEO_MAX_BYTES = 150_000_000;
const VIDEO_EXTENSION = /\.(mp4|m4v|mov)$/i;
const MOOV_READ_LIMIT = 32 * 1024 * 1024;

export type VideoCodec = "h264" | "hevc" | "other" | "unknown";
export type ReadAt = (offset: number, length: number) => Promise<Uint8Array>;

function megabytes(bytes: number) {
  return `${(bytes / 1_000_000).toFixed(bytes < 10_000_000 ? 1 : 0)}MB`;
}

/** 이름·크기로 먼저 거른다 — 문제가 없으면 "". */
export function videoFileProblem(name: string, size: number) {
  if (!VIDEO_EXTENSION.test(name)) return "MP4·MOV 영상만 올릴 수 있어요. 더 긴 영상이나 다른 형식은 유튜브에 올리고 주소를 넣어 주세요.";
  if (!(size > 0)) return "빈 파일이에요. 다른 영상을 골라 주세요.";
  if (size > ANSWER_VIDEO_MAX_BYTES) {
    return `영상이 너무 커요(${megabytes(size)}). 150MB 이하로 줄이거나, 유튜브에 '일부 공개'로 올리고 주소를 넣어 주세요.`;
  }
  return "";
}

/** 코덱 확인 결과로 안내할 말 — 올려도 되면 "". */
export function videoCodecProblem(codec: VideoCodec) {
  if (codec === "h264") return "";
  if (codec === "hevc") {
    return "아이폰 ‘높은 효율성’(HEVC) 영상이라 일부 PC·휴대폰에서 재생되지 않아요. 아이폰 설정 › 카메라 › 포맷을 ‘높은 호환성’으로 바꿔 찍거나, MP4(H.264)로 바꿔 올려 주세요.";
  }
  if (codec === "other") return "MP4(H.264) 영상만 올릴 수 있어요. MP4(H.264)로 바꿔 올리거나, 유튜브에 올리고 주소를 넣어 주세요.";
  return "영상 형식을 확인하지 못했어요. MP4(H.264)로 다시 저장해 올리거나, 유튜브에 올리고 주소를 넣어 주세요.";
}

function u32(bytes: Uint8Array, at: number) {
  return ((bytes[at] << 24) >>> 0) + (bytes[at + 1] << 16) + (bytes[at + 2] << 8) + bytes[at + 3];
}

function fourcc(bytes: Uint8Array, at: number) {
  return String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
}

const HEVC = new Set(["hvc1", "hev1", "dvh1", "dvhe"]);
const H264 = new Set(["avc1", "avc3"]);
const OTHER = new Set(["av01", "vp09", "vp08", "mp4v", "s263", "mjpa", "mjpb", "jpeg", "apcn", "apch", "apcs", "apco", "ap4h"]);

// moov 상자 안의 영상 이름표(sample entry) — HEVC 가 하나라도 있으면 HEVC 로 본다.
function codecIn(moov: Uint8Array): VideoCodec {
  let found: VideoCodec = "unknown";
  for (let at = 0; at + 4 <= moov.length; at++) {
    const first = moov[at];
    // 이름표 첫 글자(a·h·d·v·m·s·j)가 아니면 건너뛴다.
    if (first !== 0x61 && first !== 0x68 && first !== 0x64 && first !== 0x76 && first !== 0x6d && first !== 0x73 && first !== 0x6a) continue;
    const code = fourcc(moov, at);
    if (HEVC.has(code)) return "hevc";
    if (H264.has(code)) found = "h264";
    else if (found === "unknown" && OTHER.has(code)) found = "other";
  }
  return found;
}

/** MP4·MOV 의 영상 코덱 — 맨 위 상자들을 크기만 보고 건너뛰다가 moov 를 읽는다. 못 찾으면 "unknown". */
export async function sniffVideoCodec(size: number, readAt: ReadAt): Promise<VideoCodec> {
  let offset = 0;
  for (let boxes = 0; offset + 8 <= size && boxes < 256; boxes++) {
    const head = await readAt(offset, 16);
    if (head.length < 8) break;
    let boxSize = u32(head, 0);
    const type = fourcc(head, 4);
    let headerSize = 8;
    if (boxSize === 1) {
      if (head.length < 16) break;
      boxSize = u32(head, 8) * 2 ** 32 + u32(head, 12); // 4GB 넘는 상자(64비트 크기)
      headerSize = 16;
    } else if (boxSize === 0) {
      boxSize = size - offset; // 파일 끝까지
    }
    if (boxSize < headerSize) break;
    if (type === "moov") return codecIn(await readAt(offset, Math.min(boxSize, MOOV_READ_LIMIT)));
    offset += boxSize;
  }
  return "unknown";
}

/** 브라우저 File 을 조금씩 읽는 함수 */
export function fileReader(file: Blob): ReadAt {
  return async (offset, length) => new Uint8Array(await file.slice(offset, offset + length).arrayBuffer());
}
