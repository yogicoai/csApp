"use client";

import { Film, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { fileReader, sniffVideoCodec, videoCodecProblem, videoFileProblem } from "@/lib/videoFile";

// 답변에 영상 넣기(FAQ 관리·제품 맞춤 안내 공용) — 확인 → 업로드 주소 받기 → 드롭박스에 바로 올리기 → 올라간 것 확인 → '영상: 주소' 줄.
//  파일은 우리 서버를 거치지 않는다(녹음 올리기와 같은 방식). 고객 화면은 /api/answer-videos/<토큰> 으로 재생한다.
export const VIDEO_ACCEPT = "video/mp4,video/quicktime,.mp4,.m4v,.mov";

export function isVideoFile(file: File) {
  return file.type.startsWith("video/") || /\.(mp4|m4v|mov)$/i.test(file.name);
}

// 드롭박스 임시 주소로 올리기 — 큰 파일이라 진행률을 보여 주려고 fetch 대신 XHR 을 쓴다.
function uploadWithProgress(link: string, file: File, onProgress: (percent: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", link);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.min(99, Math.floor((event.loaded / event.total) * 100)));
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`드롭박스에 올리지 못했어요(${xhr.status}). 잠시 후 다시 해 주세요.`));
    xhr.onerror = () => reject(new Error("드롭박스에 올리지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요."));
    xhr.send(file);
  });
}

/** progress: 올리는 중이면 0~100, 아니면 null. upload(file): 끝나면 onLine(답변 줄), 문제가 있으면 onMessage(안내). */
export function useAnswerVideoUpload(onLine: (line: string) => void, onMessage: (message: string) => void) {
  const [progress, setProgress] = useState<number | null>(null);
  const busy = useRef(false);

  async function upload(file: File) {
    if (busy.current) return;
    const problem = videoFileProblem(file.name, file.size);
    if (problem) {
      onMessage(problem);
      return;
    }
    busy.current = true;
    setProgress(0);
    onMessage("");
    try {
      const codecProblem = videoCodecProblem(await sniffVideoCodec(file.size, fileReader(file)));
      if (codecProblem) {
        onMessage(codecProblem);
        return;
      }
      const startResponse = await fetch("/api/admin/answer-videos/upload-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName: file.name, size: file.size }),
      });
      const started = (await startResponse.json().catch(() => ({}))) as { token?: string; link?: string; error?: string };
      if (!startResponse.ok || !started.token || !started.link) throw new Error(started.error || "영상 올릴 주소를 받지 못했어요.");
      await uploadWithProgress(started.link, file, setProgress);
      const doneResponse = await fetch(`/api/admin/answer-videos/${encodeURIComponent(started.token)}/done`, { method: "POST" });
      const finished = (await doneResponse.json().catch(() => ({}))) as { line?: string; error?: string };
      if (!doneResponse.ok || !finished.line) throw new Error(finished.error || "올린 영상을 확인하지 못했어요.");
      onLine(finished.line);
    } catch (error) {
      onMessage(error instanceof Error ? error.message : "영상을 올리지 못했어요.");
    } finally {
      busy.current = false;
      setProgress(null);
    }
  }

  return { progress, upload };
}

/** [동영상 넣기] 버튼 + 숨은 파일 고르기 */
export function AnswerVideoButton({
  progress,
  onPick,
  label = "동영상 넣기",
  disabled = false,
}: {
  progress: number | null;
  onPick: (file: File) => void;
  label?: string;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={inputRef}
        className="answer-video-input"
        type="file"
        accept={VIDEO_ACCEPT}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onPick(file);
        }}
      />
      <button type="button" disabled={disabled || progress !== null} onClick={() => inputRef.current?.click()}>
        {progress !== null ? <Loader2 size={15} className="spin-icon" /> : <Film size={15} />}
        {progress !== null ? `영상 올리는 중… ${progress}%` : label}
      </button>
    </>
  );
}
