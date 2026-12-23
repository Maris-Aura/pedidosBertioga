import type { Order, OrderStatus, OrderType, PaymentDetail, PaymentMethod } from "./types";

export function formatCurrency(value: number) {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function shortOrderId(id: string) {
  return id.replace(/[^a-zA-Z0-9]/g, "").slice(-4).toUpperCase().padStart(4, "0");
}

export function orderNumberLabel(order: { id: string; display_number?: number }) {
  if (order.display_number && order.display_number > 0) {
    return String(order.display_number).padStart(4, "0");
  }
  return shortOrderId(order.id);
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Aguardando Confirmação",
  preparing: "Em Produção",
  out_for_delivery: "Saiu para Entrega",
  delivered: "Entregue",
  cancelled: "Cancelado",
};

const PICKUP_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Aguardando Confirmação",
  preparing: "Em Produção",
  out_for_delivery: "Pronto para Retirar",
  delivered: "Retirado",
  cancelled: "Cancelado",
};

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  "pending",
  "preparing",
  "out_for_delivery",
  "delivered",
];

export const KDS_ACTIVE_STATUSES: OrderStatus[] = [
  "pending",
  "preparing",
  "out_for_delivery",
];

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  pix: "Pix online",
  card_online: "Carteira digital",
  card: "Maquininha na entrega",
  cash: "Dinheiro na entrega",
  picpay: "PicPay",
};

export const PAYMENT_DETAIL_LABEL: Record<PaymentDetail, string> = {
  credit: "crédito",
  debit: "débito",
  vr: "VR",
};

export function paymentLine(order: {
  payment_method: PaymentMethod;
  payment_status?: string;
  payment_detail?: PaymentDetail | null;
  change_for?: number | null;
}) {
  const base = PAYMENT_LABEL[order.payment_method] ?? order.payment_method;
  const detail =
    order.payment_method === "card" && order.payment_detail
      ? ` · ${PAYMENT_DETAIL_LABEL[order.payment_detail]}`
      : "";
  const change =
    order.payment_method === "cash" && order.change_for
      ? ` · troco ${formatCurrency(order.change_for)}`
      : "";
  return `${base}${detail}${change}`;
}

export function orderIsCancelled(status: OrderStatus | string | null | undefined) {
  return status === "cancelled" || status === "canceled";
}

export function orderIsClosed(status: OrderStatus | string | null | undefined) {
  return status === "delivered" || orderIsCancelled(status);
}

export function orderStatusLabel(status: OrderStatus, orderType: OrderType = "delivery") {
  const labels = orderType === "pickup" ? PICKUP_STATUS_LABEL : ORDER_STATUS_LABEL;
  return labels[status] ?? String(status);
}

export function nextStatus(status: OrderStatus): OrderStatus | null {
  if (orderIsClosed(status)) return null;
  const index = ORDER_STATUS_FLOW.indexOf(status);
  return index >= 0 && index < ORDER_STATUS_FLOW.length - 1
    ? ORDER_STATUS_FLOW[index + 1]
    : null;
}

export function statusActionLabel(status: OrderStatus, orderType: OrderType = "delivery") {
  if (status === "pending") return "Aceitar Pedido";
  if (status === "preparing") {
    return orderType === "pickup" ? "Pronto para Retirar" : "Saiu para Entrega";
  }
  if (status === "out_for_delivery") {
    return orderType === "pickup" ? "Marcar Retirado" : "Marcar Entregue";
  }
  return "Concluído";
}

export function digitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

/** Celular BR com WhatsApp: DDD (2) + 9 dígitos = 11. */
export const BR_MOBILE_DIGITS = 11;

export function phoneIsComplete(value: string) {
  return digitsOnly(value).length >= BR_MOBILE_DIGITS;
}

export function formatCpf(value: string) {
  const digits = digitsOnly(value).slice(0, 11);
  return digits
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

export function formatPhone(value: string) {
  const digits = digitsOnly(value).slice(0, BR_MOBILE_DIGITS);
  if (digits.length <= 10) {
    return digits.replace(/(\d{2})(\d{4})(\d{0,4})/, "($1) $2-$3").replace(/-$/, "");
  }
  return digits.replace(/(\d{2})(\d{5})(\d{0,4})/, "($1) $2-$3").replace(/-$/, "");
}

export function whatsappPhone(phone: string) {
  const digits = digitsOnly(phone);
  // 12–13 dígitos já vêm com o país (55). 10–11 dígitos são DDD + número, inclusive DDD 55.
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  return `55${digits}`;
}

export function whatsappLink(phone: string, text: string) {
  return `https://wa.me/${whatsappPhone(phone)}?text=${encodeURIComponent(text)}`;
}

export function whatsappAppLink(phone: string, text: string) {
  return `whatsapp://send?phone=${whatsappPhone(phone)}&text=${encodeURIComponent(text)}`;
}

/** Abre o app do WhatsApp com a mensagem pronta, sem deixar aba extra no navegador. */
export function openWhatsAppChat(phone: string, text: string) {
  if (typeof window === "undefined") return;
  const digits = digitsOnly(phone);
  if (digits.length < 10) return;

  const native = whatsappAppLink(phone, text);
  const web = whatsappLink(phone, text);
  let handedOff = false;
  const markHandoff = () => {
    handedOff = true;
  };
  window.addEventListener("blur", markHandoff);
  window.addEventListener("pagehide", markHandoff);

  const link = document.createElement("a");
  link.href = native;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();

  window.setTimeout(() => {
    window.removeEventListener("blur", markHandoff);
    window.removeEventListener("pagehide", markHandoff);
    if (!handedOff) {
      window.open(web, "pb-whatsapp");
    }
  }, 700);
}

export function whatsappStatusMessage(
  order: Pick<
    Order,
    | "id"
    | "customer_name"
    | "status"
    | "order_type"
    | "display_number"
    | "scheduled_for"
    | "cancel_reason"
  >,
  storeName: string,
) {
  const code = orderNumberLabel(order);
  if (orderIsCancelled(order.status)) {
    const reason = order.cancel_reason?.trim() || "cancelado pela loja";
    return `Olá ${order.customer_name}, seu pedido #${code} na ${storeName} foi cancelado. Motivo: ${reason}. Pedimos desculpas pelo transtorno. Se quiser, você pode fazer um novo pedido pelo cardápio.`;
  }
  const status = orderStatusLabel(order.status, order.order_type);
  const when = order.scheduled_for
    ? ` Agendado para ${new Date(order.scheduled_for).toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })}.`
    : "";
  return `Olá ${order.customer_name}, seu pedido #${code} na ${storeName} está: ${status}.${when}`;
}

export function contrastText(hex: string) {
  const raw = hex.replace("#", "");
  if (raw.length < 6) return "#0f172a";
  const r = Number.parseInt(raw.slice(0, 2), 16);
  const g = Number.parseInt(raw.slice(2, 4), 16);
  const b = Number.parseInt(raw.slice(4, 6), 16);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 150 ? "#0f172a" : "#ffffff";
}
