"use client";

import Link from "next/link";
import { HelpPopup } from "@/components/HelpPopup";

export function AnswerMediaHelp() {
  return (
    <HelpPopup
      title="사진·영상 관리 사용방법"
      buttonLabel="사용방법 · 예제 보기"
      tabs={[
        {
          label: "어디에 보이나요",
          body: () => (
            <>
              <p>
                이 화면은 사진·영상을 올려 두는 <b>보관함</b>이에요. 올려 두기만 하면 고객에게 안 보이고, 아래처럼 <b>가져다 쓴 곳</b>에서 보여요.
              </p>
              <table>
                <thead>
                  <tr>
                    <th>가져다 쓴 곳</th>
                    <th>보이는 곳</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>FAQ</td>
                    <td>셀프가이드(챗봇)의 그 질문 답변</td>
                  </tr>
                  <tr>
                    <td>제품 맞춤 안내</td>
                    <td>셀프가이드 첫 화면 [내 제품 맞춤 안내]의 조회 결과</td>
                  </tr>
                  <tr>
                    <td>휴무 팝업</td>
                    <td>휴무 날 상담시간에 뜨는 홈페이지 팝업</td>
                  </tr>
                  <tr>
                    <td>응대 자산 · 자주 쓰는 답변</td>
                    <td>상담 답변을 쓸 때(고객 화면에 바로 나오지 않음)</td>
                  </tr>
                </tbody>
              </table>
              <p>각 항목 아래 이름표(예: ‘FAQ · 커버 세탁 방법’)가 지금 쓰는 곳이에요. ‘안 쓰는 중’이면 고객에게 보이지 않아요.</p>
            </>
          ),
        },
        {
          label: "등록 방법",
          body: () => (
            <>
              <p>먼저 여기에 올려 두고, 답변을 쓸 때 가져다 써요.</p>
              <ol>
                <li>
                  이 화면에서 <b>[사진 올리기]</b>나 <b>[영상 올리기]</b>를 눌러 파일을 골라요.
                </li>
                <li>
                  <b>[이름]</b>을 눌러 ‘리필비즈 넣는 법’처럼 찾기 쉬운 이름을 붙여요. 이름은 고객에게 안 보여요.
                </li>
                <li>
                  <Link href="/admin/faqs">FAQ 관리</Link>나 <Link href="/admin/product-guides">제품 맞춤 안내</Link>에서{" "}
                  <b>[보관함에서 고르기]</b>를 눌러 골라 넣어요.
                </li>
                <li>
                  답변에 ‘사진: 주소’, ‘영상: 주소’ 줄이 생겨요. 이 줄이 있는 자리에 보이니, 원하는 곳으로 옮기세요.
                </li>
                <li>
                  <b>저장</b>을 눌러야 고객 화면에 보이고, 이 화면에도 쓰는 곳이 표시돼요.
                </li>
              </ol>
              <ul>
                <li>답변 쓰는 화면에서 바로 올려도 돼요([사진 넣기]·[동영상 넣기]). 그것도 이 보관함에 저장돼요.</li>
                <li>사진: JPG · PNG · GIF</li>
                <li>영상: MP4 · MOV, 150MB까지. 아이폰 영상이 안 올라가면 설정 &gt; 카메라 &gt; 포맷을 ‘높은 호환성’으로 바꿔 다시 찍어 주세요.</li>
                <li>유튜브 영상은 파일 대신 주소를 답변에 넣어요(‘일부 공개’로 올린 영상). 유튜브 영상은 이 목록에 나오지 않아요.</li>
                <li>
                  휴무 팝업 이미지도 <Link href="/admin/leave">연차 관리</Link>에서 [보관함에서 고르기]로 가져와요.
                </li>
              </ul>
            </>
          ),
        },
        {
          label: "예제",
          body: () => (
            <>
              <article className="help-popup-example">
                <small>같은 영상을 다른 답변에도 쓰기</small>
                <b>리필비즈 보충 영상을 FAQ와 제품 맞춤 안내에 함께 넣기</b>
                <p>{"1. 여기에 영상을 한 번 올리고 이름을 붙여요.\n2. FAQ 답변에서 [보관함에서 고르기]로 넣고 저장해요.\n3. 제품 맞춤 안내에서도 똑같이 골라 넣어요. 다시 올릴 필요가 없어요."}</p>
              </article>
              <article className="help-popup-example">
                <small>답변 글 안에 넣은 모양</small>
                <b>글 → 영상 → 글 순서로 보여 주기</b>
                <p>{"지퍼를 열고 비즈를 넣어 주세요.\n영상: https://…/api/answer-videos/…\n다 넣은 뒤 안쪽 지퍼부터 닫아요."}</p>
              </article>
              <article className="help-popup-example">
                <small>필요 없는 파일 정리하기</small>
                <b>안 쓰는 것만 골라 지우기</b>
                <p>
                  {
                    "1. [안 쓰는 것만 보기]를 켜요.\n2. 확인하고 [지우기]를 눌러요.\n· 쓰는 곳이 있으면 지울 수 없어요. 답변에서 그 줄을 먼저 빼고 저장해 주세요.\n· 영상은 드롭박스 ‘삭제된 파일’에서 되살릴 수 있지만, 사진은 되살릴 수 없어요."
                  }
                </p>
              </article>
            </>
          ),
        },
      ]}
    />
  );
}
