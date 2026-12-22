// 셀프가이드 '실시간 배송조회'(자사몰) — 서버 전용.
//  · 회원 ID 로는 최근 주문의 주문일·배송 상태·상품 수만 돌려준다(주문번호·상품명·송장 번호 없음).
//  · cafe24 서명으로 확인한 로그인 회원(lib/cafe24/memberToken)에게는 그 회원 주문의 주문번호·상품명·송장 번호까지.
//  · 주문자(또는 받는 분) 이름과 휴대폰 번호가 둘 다 맞는 주문에도 주문번호·상품명·송장 번호를 돌려준다
//    (내 제품 찾기와 같은 확인 — 틀린 시도도 같은 기록에 센다, api/cafe24/shipment).
//  결제 금액·이름·번호 같은 다른 주문 정보는 어느 쪽에도 넣지 않는다.
import {
  type OrderCandidate,
  attachLookupShipments,
  getMemberOrdersForLookup,
  searchOrdersByPhone,
} from "@/lib/cafe24/service";
import { stripDiscontinuedName } from "@/lib/discontinued";
import { kstToday, shiftDay } from "@/lib/liveChatHours";
import { isNonProduct } from "@/lib/productCatalog";
import { displayName, nameMatches } from "@/lib/purchaseLookup";

export const DELIVERY_DAYS = 14;
const DELIVERY_LIMIT = 5;

export type DeliveryStatus = { orderDate: string; status: string; itemCount: number };
export type DeliveryDetail = DeliveryStatus & {
  orderId: string;
  itemName: string;
  carrierName: string;
  trackingNumber: string;
  trackingUrl: string;
};

// 쇼핑백·배송비 같은 줄은 상품 수·상품명에서 뺀다.
function productItems(order: OrderCandidate) {
  return order.items.filter((item) => item.name.trim() && !isNonProduct(item.name));
}

export function newestOrders(orders: OrderCandidate[]) {
  return [...orders].sort((a, b) => b.orderDate.localeCompare(a.orderDate)).slice(0, DELIVERY_LIMIT);
}

export function toDeliveryStatus(order: OrderCandidate): DeliveryStatus {
  return { orderDate: order.orderDate.slice(0, 10), status: order.status, itemCount: productItems(order).length };
}

export function toDeliveryDetail(order: OrderCandidate): DeliveryDetail {
  const first = productItems(order)[0]?.name ?? "";
  const shipment = order.shipment;
  const trackingNumber = shipment?.trackingNumber.trim() ?? "";
  const trackingUrl = shipment?.trackingUrl ?? "";
  return {
    ...toDeliveryStatus(order),
    orderId: order.orderId,
    itemName: first ? stripDiscontinuedName(displayName(first)) : "",
    carrierName: trackingNumber ? (shipment?.carrierName ?? "") : "",
    trackingNumber,
    // 송장 번호가 있을 때만, 그리고 웹 주소일 때만 '실시간 배송조회' 단추를 단다.
    trackingUrl: trackingNumber && /^https?:\/\//i.test(trackingUrl) ? trackingUrl : "",
  };
}

// 회원 ID 로 — 배송 상태만
export async function memberDeliveryStatuses(memberId: string): Promise<DeliveryStatus[]> {
  return newestOrders(await getMemberOrdersForLookup(memberId, DELIVERY_DAYS)).map(toDeliveryStatus);
}

// 서명으로 확인한 로그인 회원 — 그 회원의 주문을 송장까지
export async function memberDeliveries(memberId: string): Promise<DeliveryDetail[]> {
  const orders = newestOrders(await getMemberOrdersForLookup(memberId, DELIVERY_DAYS));
  return (await attachLookupShipments(orders)).map(toDeliveryDetail);
}

// 이름 + 휴대폰 번호로 — 둘 다 맞는 주문만 송장까지. null: 자사몰이 휴대폰 번호 검색을 받지 않아 확인할 수 없음.
export async function verifiedDeliveries(name: string, digits: string, today = kstToday()): Promise<DeliveryDetail[] | null> {
  const found = await searchOrdersByPhone(digits, shiftDay(today, -DELIVERY_DAYS), today);
  if (!found) return null;
  const matched = newestOrders(found.orders.filter((order) => nameMatches(order, name)));
  return (await attachLookupShipments(matched)).map(toDeliveryDetail);
}
