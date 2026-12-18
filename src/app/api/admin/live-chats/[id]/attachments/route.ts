import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { shareOrigin } from "@/lib/appUrl";
import { adminView, appendMessage, findChatById } from "@/lib/liveChat";
import { discardChatImage, publicOrigin, readChatImage, saveChatImage } from "@/lib/liveChatImages";
import { isKakaoConfigured, KakaoSendError, replyImageByKakao } from "@/lib/kakaoTalk";
import { KAKAO_VIA, TALK_VIA } from "@/lib/liveChatOptions";
import { isNaverTalkConfigured, replyImageByTalk, TalkSendError } from "@/lib/naverTalk";

type RouteContext = { params: Promise<{ id: string }> };

// 카카오는 톡브릿지가 카카오에 올린 뒤 보내 글보다 오래 걸린다.
export const maxDuration = 60;

// 상담원이 사진 한 장을 보낸다(multipart: file). 여러 장은 화면이 한 장씩 차례로 부른다.
//  사진은 이 서버에 보관하고 대화에 "[사진] /api/live-chat-images/<토큰>" 으로 남긴다(어드민·셀프가이드 고객 화면이 이 주소로 본다).
//  카카오 상담톡: 파일을 톡브릿지 첨부 발신으로 · 네이버 톡톡: 톡톡 서버가 이 서버의 사진 주소에서 받아 가게(이 PC 에서 보내도 앱 서버 주소) · 셀프가이드: 대화에 남기면 끝.
//  메신저로 못 보낸 사진도 대화에 '못 보냄'으로 남겨 함께 돌려준다(글 답변과 같은 규칙).
export async function POST(request: Request, context: RouteContext) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await context.params;

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "사진을 받지 못했어요. 다시 보내 주세요." }, { status: 400 });
  const image = await readChatImage(form.get("file"));
  if ("error" in image) return NextResponse.json({ error: image.error }, { status: 400 });

  const chat = await findChatById(id);
  if (!chat) return NextResponse.json({ error: "상담을 찾을 수 없습니다." }, { status: 404 });
  if (chat.status === "closed") {
    return NextResponse.json({ error: "종료된 상담입니다. 다시 열고 보내 주세요." }, { status: 409 });
  }

  const via = chat.source?.via;
  if (via === TALK_VIA && !isNaverTalkConfigured()) {
    return NextResponse.json({ error: "네이버 톡톡 연결 설정이 없어 사진을 보낼 수 없어요." }, { status: 409 });
  }
  if (via === KAKAO_VIA && !isKakaoConfigured()) {
    return NextResponse.json({ error: "카카오 상담톡(톡브릿지) 연결 설정이 없어 사진을 보낼 수 없어요." }, { status: 409 });
  }

  const saved = await saveChatImage(chat._id, image.bytes, image.type);

  try {
    if (via === TALK_VIA || via === KAKAO_VIA) {
      const sent =
        via === TALK_VIA
          ? await replyImageByTalk(chat, saved.text, `${shareOrigin(publicOrigin(request))}${saved.path}`)
          : await replyImageByKakao(chat, saved.text, image);
      if (!sent) return NextResponse.json({ error: "상담을 찾을 수 없습니다." }, { status: 404 });
      if (!sent.ok) return NextResponse.json({ error: sent.error, message: sent.message }, { status: 502 });
      return NextResponse.json({ message: sent.message, chat: adminView(sent.chat) }, { status: 201 });
    }
  } catch (error) {
    // 대화에 남기기 전에 막힌 경우(고객 정보·계정 설정 없음) — 보관한 사진도 지운다.
    await discardChatImage(saved.token);
    if (error instanceof TalkSendError || error instanceof KakaoSendError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }

  const result = await appendMessage(chat._id, "agent", saved.text, {
    status: "active",
    ...(chat.firstResponseAt ? {} : { firstResponseAt: new Date() }),
  });
  if (!result) return NextResponse.json({ error: "상담을 찾을 수 없습니다." }, { status: 404 });
  return NextResponse.json({ message: result.message, chat: adminView(result.chat) }, { status: 201 });
}
