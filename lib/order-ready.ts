import { isDeliveryPaymentMethod, isOnlinePaymentMethod } from "@/lib/apply-payment";
import { orderIsCancelled } from "@/lib/format";
import { orderIsScheduledUpcoming } from "@/lib/order-schedule";
import type { OrderWithDetails, PaymentMethod, PaymentStatus } from "@/lib/types";

type VisibleOrder = {
  payment_method: PaymentMethod;
  payment_status?: PaymentStatus | null;
};

/**
 * Cozinha só vê pedido pago online, ou pagamento na entrega (dinheiro / maquininha).
 * Pix, cartão no site e PicPay ficam ocultos até payment_status === "paid".
 */
export function orderIsConfirmed(order: VisibleOrder) {
  const status = order.payment_status ?? "pending";
  if (status === "expired") return false;
  if (isOnlinePaymentMethod(order.payment_method)) {
    return status === "paid";
  }
  if (isDeliveryPaymentMethod(order.payment_method)) {
    return true;
  }
  return status === "paid";
}

export function kitchenShouldSeeOrder(order: VisibleOrder) {
  return orderIsConfirmed(order);
}

export function kitchenNeedsAttention(order: VisibleOrder & { status?: string; scheduled_for?: string | null }) {
  return (
    kitchenShouldSeeOrder(order) &&
    order.status === "pending" &&
    !orderIsScheduledUpcoming(order)
  );
}

export function kitchenVisibleOrders(orders: OrderWithDetails[]) {
  return orders.filter(orderIsConfirmed);
}

export function confirmedOrders(orders: OrderWithDetails[]) {
  return orders.filter(orderIsConfirmed);
}

export function saleOrders(orders: OrderWithDetails[]) {
  return orders.filter((order) => orderIsConfirmed(order) && !orderIsCancelled(order.status));
}
