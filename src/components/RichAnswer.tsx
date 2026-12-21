"use client";

import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { answerImageSrc, FAQ_IMAGE_LABEL } from "@/lib/answerImages";
import { ANSWER_VIDEO_LABEL, answerVideoSrc, youtubeEmbedUrl } from "@/lib/answerVideos";

type RichAnswerProps = {
  text: string;
  // AI 답변을 받는 중 — 아직 다 안 온 마지막 줄의 사진 주소는 그리지 않는다(반쪽 주소로 사진을 부르지 않게).
  streaming?: boolean;
};

type AnswerPart =
  | { type: "text"; text: string }
  | { type: "link"; label: string; url: string }
  | { type: "image"; src: string; caption: string }
  | { type: "video"; src: string; caption: string }
  | { type: "youtube"; label: string; url: string; embedUrl: string };

const urlPattern = /(https?:\/\/[^\s]+)/g;

function cleanUrl(url: string) {
  return url.replace(/[),.。]+$/g, "");
}

function labelForUrl(line: string, url: string) {
  const labelMatch = line.match(/[*\-\s]*([^:：\n]+?)(?:\s*[:：]\s*)https?:\/\//);
  const rawLabel = labelMatch?.[1]?.replace(/보러가기|바로가기/g, "").trim();

  if (rawLabel) {
    return `${rawLabel} 보러가기`;
  }

  if (url.includes("youtube.com") || url.includes("youtu.be")) {
    return "영상 보기";
  }

  if (url.includes("naver.com")) {
    return "리필비즈 보러가기";
  }

  return "자세히 보기";
}

// 사진 줄의 이름표('설명: 주소' 의 설명) — '사진'·'이미지' 처럼 뜻 없는 이름표는 캡션으로 쓰지 않는다.
function imageCaption(line: string) {
  const caption = line.match(/[*\-\s]*([^:：\n]+?)(?:\s*[:：]\s*)https?:\/\//)?.[1]?.trim() ?? "";
  return caption === FAQ_IMAGE_LABEL || caption === "이미지" || caption === "사진 보기" ? "" : caption;
}

// 영상 줄의 이름표 — '영상'·'동영상' 같은 뜻 없는 이름표는 캡션으로 쓰지 않는다.
function videoCaption(line: string) {
  const caption = line.match(/[*\-\s]*([^:：\n]+?)(?:\s*[:：]\s*)https?:\/\//)?.[1]?.trim() ?? "";
  return caption === ANSWER_VIDEO_LABEL || caption === "동영상" || caption === "영상 보기" ? "" : caption;
}

function isSupportChannelLink(line: string, url: string, label: string) {
  const target = `${line} ${url} ${label}`.toLowerCase();

  const isTalkLabel = /카카오\s*플친|카카오플친|카카오\s*상담|네이버\s*톡톡|네이버톡톡|톡톡/.test(target);

  return (
    isTalkLabel ||
    target.includes("pf.kakao.com") ||
    target.includes("talk.naver.com") ||
    target.includes("talktalk")
  );
}

function parseAnswer(text: string, streaming = false): AnswerPart[] {
  const parts: AnswerPart[] = [];
  const lines = text.split("\n");

  for (const [lineIndex, line] of lines.entries()) {
    const unfinished = streaming && lineIndex === lines.length - 1;
    const matches = Array.from(line.matchAll(urlPattern));

    if (matches.length === 0) {
      if (line.trim()) {
        parts.push({ type: "text", text: line });
      }
      continue;
    }

    const textBeforeUrl = line.slice(0, matches[0].index).replace(/[*\-\s]*[^:：\n]+?[:：]\s*$/g, "").trim();

    if (textBeforeUrl) {
      parts.push({ type: "text", text: textBeforeUrl });
    }

    for (const match of matches) {
      const url = cleanUrl(match[0]);
      const imageSrc = answerImageSrc(url);

      if (imageSrc) {
        if (!unfinished) parts.push({ type: "image", src: imageSrc, caption: imageCaption(line) });
        continue;
      }

      const videoSrc = answerVideoSrc(url);

      if (videoSrc) {
        if (!unfinished) parts.push({ type: "video", src: videoSrc, caption: videoCaption(line) });
        continue;
      }

      const embedUrl = youtubeEmbedUrl(url);
      const label = labelForUrl(line, url);

      if (isSupportChannelLink(line, url, label)) {
        continue;
      }

      if (embedUrl) {
        parts.push({ type: "youtube", label, url, embedUrl });
      } else {
        parts.push({ type: "link", label, url });
      }
    }
  }

  return parts;
}

export function RichAnswer({ text, streaming = false }: RichAnswerProps) {
  const parts = parseAnswer(text, streaming);

  return (
    <div className="rich-answer">
      {parts.map((part, index) => {
        if (part.type === "text") {
          return <p key={`${part.type}-${index}`}>{part.text}</p>;
        }

        if (part.type === "image") {
          return <AnswerImage key={`${part.type}-${index}-${part.src}`} src={part.src} caption={part.caption} />;
        }

        if (part.type === "video") {
          // 관리 화면에서 올린 영상 — 주소가 드롭박스 임시 재생 주소로 넘겨 준다. 처음에는 길이·첫 화면 정보만 받는다.
          return (
            <figure className="answer-video" key={`${part.type}-${index}-${part.src}`}>
              <video src={part.src} controls playsInline preload="metadata" aria-label={part.caption || "안내 영상"} />
              {part.caption && <figcaption>{part.caption}</figcaption>}
            </figure>
          );
        }

        if (part.type === "youtube") {
          return (
            <div className="video-answer" key={`${part.type}-${index}`}>
              <iframe
                src={part.embedUrl}
                title={part.label}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
              <a href={part.url} target="_blank" rel="noreferrer">
                <ExternalLink size={15} />
                {part.label}
              </a>
            </div>
          );
        }

        return (
          <a className="answer-cta" href={part.url} target="_blank" rel="noreferrer" key={`${part.type}-${index}`}>
            <ExternalLink size={16} />
            {part.label}
          </a>
        );
      })}
    </div>
  );
}

// 답변 속 사진 — 누르면 원본을 새 창으로. 못 불러오면(지워졌거나 주소가 틀림) 아무것도 안 보인다.
function AnswerImage({ src, caption }: { src: string; caption: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  return (
    <figure className="answer-image">
      <a href={src} target="_blank" rel="noreferrer noopener">
        <img src={src} alt={caption || "안내 사진"} loading="lazy" onError={() => setBroken(true)} />
      </a>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}
