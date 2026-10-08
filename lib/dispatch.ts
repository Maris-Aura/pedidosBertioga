import { fullDeliveryAddress, mapsDirectionsUrl } from "@/lib/maps";
import {
  formatCurrency,
  PAYMENT_LABEL,
  orderNumberLabel,
} from "@/lib/format";
import { SITE_URL } from "@/lib/site";
import type { OrderWithDetails, Store } from "@/lib/types";

export function appUrl(path: string) {
  if (typeof window !== "undefined") return `${window.location.origin}${path}`;
  return `${SITE_URL}${path}`;
}

export function orderMapsQuery(order: OrderWithDetails) {
  return fullDeliveryAddress(order.address, order.neighborhood?.name);
}

export function courierPanelPath(storeSlug: string, courierId: string) {
  return `/${storeSlug}/entregador/${courierId}`;
}

export function customerPixReceiptMessage(store: Store, order?: OrderWithDetails) {
  if (!order) {
    return `Olá, vou enviar o comprovante PIX do meu pedido na ${store.name}.`;
  }
  return [
    `Olá, paguei no PIX o pedido #${orderNumberLabel(order)} na ${store.name}.`,
    "Segue o comprovante.",
    formatCurrency(order.total_amount),
  ].join("\n");
}

export function customerPicPayReceiptMessage(store: Store, order?: OrderWithDetails) {
  if (!order) {
    return `Olá, vou enviar o comprovante PicPay do meu pedido na ${store.name}.`;
  }
  return [
    `Olá, paguei no PicPay o pedido #${orderNumberLabel(order)} na ${store.name}.`,
    "Segue o comprovante.",
    formatCurrency(order.total_amount),
  ].join("\n");
}

export function customerContactStoreMessage(store: Store, order?: OrderWithDetails) {
  if (order) return customerTalkAboutOrderMessage(store, order);
  return `Olá, quero falar com a ${store.name}.`;
}

export function customerTalkAboutOrderMessage(store: Store, order: OrderWithDetails) {
  const items = order.items
    .map((item) => `${item.quantity}x ${item.product_name}`)
    .join(", ");
  const address =
    order.order_type === "delivery"
      ? orderMapsQuery(order)
      : "Retirada na loja";
  return [
    `Olá, sou ${order.customer_name} e quero falar sobre o pedido #${orderNumberLabel(order)} na ${store.name}.`,
    items,
    address,
    `${PAYMENT_LABEL[order.payment_method]} · ${formatCurrency(order.total_amount)}`,
    order.scheduled_for
      ? `Agendado para ${new Date(order.scheduled_for).toLocaleString("pt-BR", {
          timeZone: "America/Sao_Paulo",
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        })}`
      : "",
    order.notes ? `Obs: ${order.notes}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function courierDispatchMessage(
  store: Store,
  storeSlug: string,
  order: OrderWithDetails,
) {
  const query = orderMapsQuery(order);
  return [
    `Entrega #${orderNumberLabel(order)} — ${store.name}`,
    `Cliente: ${order.customer_name} · ${order.customer_phone}`,
    `Endereço: ${query}`,
    `Mapa: ${mapsDirectionsUrl(query)}`,
    `Seu painel: ${appUrl(courierPanelPath(storeSlug, order.courier_id || ""))}`,
    `Pagamento: ${PAYMENT_LABEL[order.payment_method]} · ${formatCurrency(order.total_amount)}`,
    courierPaymentReminder(order),
    order.scheduled_for
      ? `Agendado para ${new Date(order.scheduled_for).toLocaleString("pt-BR", {
          timeZone: "America/Sao_Paulo",
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        })}`
      : "",
    order.notes ? `Obs: ${order.notes}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function courierPaymentReminder(
  order: Pick<
    OrderWithDetails,
    "payment_method" | "change_for" | "payment_status" | "payment_detail"
  >,
) {
  if (order.payment_status === "paid") {
    return "Já pago online. Não cobrar na entrega.";
  }
  if (order.payment_method === "pix" || order.payment_method === "card_online") {
    return "Ainda aguarda pagamento online.";
  }
  if (order.payment_method === "card") {
    const kind =
      order.payment_detail === "debit"
        ? "débito"
        : order.payment_detail === "vr"
          ? "VR"
          : "crédito";
    return `Lembrete: leve a maquininha. Cliente paga no ${kind}.`;
  }
  if (order.payment_method === "cash") {
    if (order.change_for) {
      return `Lembrete: leve troco. Cliente paga em dinheiro, troco para ${formatCurrency(order.change_for)}.`;
    }
    return "Lembrete: cliente paga em dinheiro. Confira se precisa de troco.";
  }
  return "";
}
