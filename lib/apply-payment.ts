import { loadRemoteStore } from "@/lib/remote-store";
import { saveRemoteOrder } from "@/lib/remote-orders";
import { orderIsScheduledUpcoming } from "@/lib/order-schedule";
import { storeIsReceivingOrders } from "@/lib/store-hours";
import type { OrderWithDetails, PaymentStatus } from "@/lib/types";

export async function applyPaymentStatus(
  order: OrderWithDetails,
  paymentStatus: PaymentStatus,
  extra: Partial<OrderWithDetails> = {},
) {
  if (order.payment_status === "paid" && paymentStatus !== "paid") {
    return order;
  }
  let status = order.status;
  if (paymentStatus === "paid" && order.status === "pending") {
    const loaded = await loadRemoteStore(order.store_id);
    const store = loaded.data?.stores.find((item) => item.id === order.store_id);
    if (
      store?.auto_accept_orders &&
      storeIsReceivingOrders(store) &&
      !orderIsScheduledUpcoming(order)
    ) {
      status = "preparing";
    }
  }
  const next: OrderWithDetails = {
    ...order,
    ...extra,
    payment_status: paymentStatus,
    status,
  };
  await saveRemoteOrder(next);
  return next;
}

export function isOnlinePaymentMethod(method: OrderWithDetails["payment_method"]) {
  return method === "pix" || method === "card_online" || method === "picpay";
}

export function isDeliveryPaymentMethod(method: OrderWithDetails["payment_method"]) {
  return method === "card" || method === "cash";
}
