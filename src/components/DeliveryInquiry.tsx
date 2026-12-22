"use client";

import { AlertCircle, ExternalLink, Loader2, LogIn, Package, ShieldCheck, Truck } from "lucide-react";
import { type FormEvent, useEffect, useState, useSyncExternalStore } from "react";

// 회원 ID 로 본 배송 상태 — 주문번호·상품명·송장 번호는 오지 않는다(api/cafe24/shipment).
type StatusRow = { orderDate: string; status: string; itemCount: number };
// cafe24 서명으로 확인한 로그인 회원의 주문, 또는 주문자(또는 받는 분) 이름과 휴대폰 번호가 둘 다 맞은 주문
type DetailRow = StatusRow & {
  orderId: string;
  itemName: string;
  carrierName: string;
  trackingNumber: string;
  trackingUrl: string;
};

type Props = {
  memberId: string;
  // 그 회원이 맞다는 cafe24 서명(chatbot.js → cs:member). 서버가 확인하면 이름·번호 확인 없이 송장까지 보여 준다.
  memberToken?: string;
  onMemberTokenExpired?: () => void;
};

// 자사몰(cafe24 mall) 로그인·주문조회 페이지. 단독 접속(콜 URL 등) 사용자는 이 곳으로 직접 이동한다.
// returnUrl 로 자사몰 주문내역(배송조회) 페이지를 지정 → 로그인 후 바로 배송 확인 가능.
const MALL_ORIGIN = "https://yogibo.kr";
const MALL_ORDER_LIST_PATH = "/myshop/order/list.html";
const MALL_ORDER_LIST_URL = `${MALL_ORIGIN}${MALL_ORDER_LIST_PATH}`;
const MALL_LOGIN_URL = `${MALL_ORIGIN}/member/login.html?returnUrl=${encodeURIComponent(MALL_ORDER_LIST_PATH)}`;

// iframe 안(자사몰 embed)인지 / 단독 접속(콜 URL)인지 — 서버에서 그릴 때는 embed 로 본다.
const noSubscribe = () => () => {};
function readEmbedded() {
  try {
    return window.self !== window.top;
  } catch {
    return true; // cross-origin 접근 예외 시엔 embed 로 간주 (안전한 기본값)
  }
}

function dayLabel(day: string) {
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(day);
  return match ? `${Number(match[1])}월 ${Number(match[2])}일` : day;
}

function statusTone(status: string) {
  if (/취소|반품|교환|보류/.test(status)) return " is-muted";
  if (/배송 완료|구매 확정/.test(status)) return " is-done";
  return "";
}

type Loaded = { orders?: StatusRow[]; details?: DetailRow[]; error?: string; expired?: boolean };

async function fetchStatuses(memberId: string, memberToken: string): Promise<Loaded> {
  try {
    const response = await fetch("/api/cafe24/shipment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(memberToken ? { memberId, memberToken } : { memberId }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return { error: data.error ?? `조회에 실패했습니다 (상태 ${response.status})` };
    const rows = Array.isArray(data.orders) ? data.orders : [];
    if (data.mode === "member-verified") return { details: rows };
    return { orders: rows, expired: data.memberToken === "expired" };
  } catch {
    return { error: "배송 조회 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요." };
  }
}

export function DeliveryInquiry({ memberId, memberToken = "", onMemberTokenExpired }: Props) {
  const isEmbedded = useSyncExternalStore(noSubscribe, readEmbedded, () => true);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<({ key: string } & Loaded) | null>(null);
  // 이름·번호로 확인한 결과는 그 회원 ID 화면에서만 쓴다(로그아웃·다른 회원이면 다시 확인).
  const [verified, setVerified] = useState<{ memberId: string; orders: DetailRow[] } | null>(null);
  const loadKey = `${memberId}#${memberToken}#${attempt}`;

  useEffect(() => {
    if (!memberId) return;
    let cancelled = false;
    void fetchStatuses(memberId, memberToken).then((result) => {
      if (cancelled) return;
      setLoaded({ key: loadKey, ...result });
      if (result.expired) onMemberTokenExpired?.();
    });
    return () => {
      cancelled = true;
    };
  }, [memberId, memberToken, loadKey, onMemberTokenExpired]);

  function handleLogin() {
    if (typeof window === "undefined") return;
    if (isEmbedded) {
      // 자사몰 iframe embed → 부모(자사몰)에게 로그인 요청. 부모가 mall 안에서 로그인 이동.
      window.parent?.postMessage({ type: "cs:request-login" }, "*");
    } else {
      // 단독 접속(콜 URL 등) → 부모가 없으므로 자사몰 로그인 페이지로 브라우저를 직접 이동.
      window.location.href = MALL_LOGIN_URL;
    }
  }

  if (!memberId) {
    return (
      <div className="delivery-inquiry delivery-empty">
        <div className="delivery-empty-icon">
          <AlertCircle size={28} />
        </div>
        <h3>로그인이 필요합니다</h3>
        {isEmbedded ? (
          <p>
            배송 정보를 확인하려면 자사몰에 로그인해 주세요.
            <br />
            로그인 후 다시 이 페이지로 돌아오시면 자동으로 조회됩니다.
          </p>
        ) : (
          <p>
            배송 조회는 자사몰 로그인이 필요합니다.
            <br />
            아래 버튼을 누르면 자사몰(yogibo.kr)로 이동해 로그인 후 주문·배송 내역을 확인하실 수 있어요.
          </p>
        )}
        <button type="button" className="delivery-login-btn" onClick={handleLogin}>
          <LogIn size={16} />
          {isEmbedded ? "로그인 하러 가기" : "자사몰에서 배송 조회하기"}
        </button>
      </div>
    );
  }

  if (verified && verified.memberId === memberId) return <DeliveryDetails orders={verified.orders} />;

  if (!loaded || loaded.key !== loadKey) {
    return (
      <div className="delivery-inquiry delivery-loading">
        <Loader2 size={22} className="spin-icon" />
        <p>최근 배송 내역을 불러오는 중이에요…</p>
      </div>
    );
  }

  if (loaded.error) {
    return (
      <div className="delivery-inquiry delivery-error">
        <AlertCircle size={22} />
        <p>{loaded.error}</p>
        <button type="button" className="delivery-retry-btn" onClick={() => setAttempt((value) => value + 1)}>
          다시 시도
        </button>
      </div>
    );
  }

  if (loaded.details) {
    if (!loaded.details.length) {
      return (
        <div className="delivery-inquiry delivery-empty">
          <div className="delivery-empty-icon">
            <Package size={28} />
          </div>
          <h3>최근 배송 내역이 없어요</h3>
          <p>최근 14일간의 주문·배송 내역이 표시됩니다.</p>
        </div>
      );
    }
    return <DeliveryDetails orders={loaded.details} badge="로그인 확인됨" />;
  }

  const orders = loaded.orders ?? [];
  if (orders.length === 0) {
    return (
      <div className="delivery-inquiry delivery-empty">
        <div className="delivery-empty-icon">
          <Package size={28} />
        </div>
        <h3>최근 배송 내역이 없어요</h3>
        <p>최근 14일간의 주문·배송 내역이 표시됩니다.</p>
      </div>
    );
  }

  return (
    <div className="delivery-inquiry">
      <div className="delivery-head">
        <Truck size={18} />
        <h3>최근 배송 상태</h3>
      </div>
      <ul className="delivery-list">
        {orders.map((order, index) => (
          <li key={`${order.orderDate}-${index}`} className="delivery-card delivery-brief">
            <span className="delivery-brief-when">
              {dayLabel(order.orderDate)} 주문
              {order.itemCount > 0 && <small> · 상품 {order.itemCount}개</small>}
            </span>
            <span className={`delivery-status-badge${statusTone(order.status)}`}>{order.status || "주문 확인 중"}</span>
          </li>
        ))}
      </ul>
      <DeliveryVerify onVerified={(rows) => setVerified({ memberId, orders: rows })} />
    </div>
  );
}

// 주문번호·상품명·송장 번호 보기 — 주문할 때 적은 이름과 휴대폰 번호가 둘 다 맞아야 한다.
function DeliveryVerify({ onVerified }: { onVerified: (orders: DetailRow[]) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/cafe24/shipment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "확인하지 못했어요. 잠시 뒤 다시 해 주세요.");
      onVerified(Array.isArray(body.orders) ? body.orders : []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "확인하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  const ready = name.trim().length >= 2 && phone.replace(/\D/g, "").length >= 10;

  return (
    <div className="delivery-verify">
      <p className="delivery-verify-lead">
        <ShieldCheck size={15} aria-hidden="true" />
        <span>주문번호·상품·송장 번호는 주문할 때 적은 이름과 휴대폰 번호를 확인한 뒤에 보여 드려요.</span>
      </p>
      {open ? (
        <form className="my-product-form" onSubmit={submit}>
          <label>
            <span>주문자 이름</span>
            <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={30} placeholder="홍길동" />
          </label>
          <label>
            <span>휴대폰 번호</span>
            <input
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              autoComplete="tel"
              inputMode="tel"
              maxLength={20}
              placeholder="010-1234-5678"
            />
          </label>
          <button type="submit" disabled={!ready || busy}>
            {busy ? (
              <>
                <Loader2 size={16} className="spin-icon" /> 확인하는 중…
              </>
            ) : (
              "송장 번호 보기"
            )}
          </button>
          <p className="my-product-note">
            <ShieldCheck size={13} aria-hidden="true" />
            <span>주문자(또는 받는 분)의 이름과 번호가 둘 다 맞는 최근 14일 주문만 보여요. 입력한 이름·번호는 확인에만 써요.</span>
          </p>
        </form>
      ) : (
        <button type="button" className="delivery-verify-open" onClick={() => setOpen(true)}>
          이름·휴대폰 번호로 확인하기
        </button>
      )}
      {error && (
        <p className="my-product-error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          {error}
        </p>
      )}
      <a className="delivery-mall-link" href={MALL_ORDER_LIST_URL} target="_top" rel="noreferrer">
        주문조회 페이지에서 바로 보기 <ExternalLink size={13} aria-hidden="true" />
      </a>
    </div>
  );
}

function DeliveryDetails({ orders, badge = "본인 확인됨" }: { orders: DetailRow[]; badge?: string }) {
  return (
    <div className="delivery-inquiry">
      <div className="delivery-head">
        <Truck size={18} />
        <h3>최근 배송 내역</h3>
        <span className="delivery-verified">
          <ShieldCheck size={13} aria-hidden="true" /> {badge}
        </span>
      </div>
      <ul className="delivery-list">
        {orders.map((order) => (
          <li key={order.orderId} className="delivery-card">
            <div className="delivery-card-head">
              <span className="delivery-order-id">주문번호 {order.orderId}</span>
              {order.orderDate && <span className="delivery-order-date">{order.orderDate}</span>}
            </div>
            {order.itemName && (
              <p className="delivery-order-items">
                {order.itemName}
                {order.itemCount > 1 ? ` 외 ${order.itemCount - 1}건` : ""}
              </p>
            )}
            <div className="delivery-shipment">
              <div className="delivery-status">
                <span className={`delivery-status-badge${statusTone(order.status)}`}>{order.status || "주문 확인 중"}</span>
              </div>
              {order.trackingNumber ? (
                <p className="delivery-tracking">
                  <strong>{order.carrierName}</strong> · {order.trackingNumber}
                </p>
              ) : (
                <p className="delivery-no-shipment">아직 송장 번호가 등록되지 않았어요.</p>
              )}
              {order.trackingUrl && (
                <a href={order.trackingUrl} target="_blank" rel="noreferrer" className="delivery-tracking-btn">
                  <Truck size={15} />
                  실시간 배송조회
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
