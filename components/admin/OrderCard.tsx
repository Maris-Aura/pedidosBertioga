"use client";

import { useRef, useState } from "react";
import { ChevronDown, MessageCircle, Printer, XCircle } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { getOrdersByStore } from "@/lib/demo-db";
import { buildLoyaltyProfile } from "@/lib/loyalty";
import { LoyaltyBadge } from "@/components/client/LoyaltyBadge";
import type { Courier, OrderWithDetails, Store } from "@/lib/types";
import {
  formatCurrency,
  nextStatus,
  openWhatsAppChat,
  orderIsCancelled,
  orderIsClosed,
  orderNumberLabel,
  orderStatusLabel,
  paymentLine,
  statusActionLabel,
  whatsappStatusMessage,
} from "@/lib/format";
import { fullDeliveryAddress } from "@/lib/maps";
import { MapPreview } from "@/components/ui/MapPreview";
import { courierDispatchMessage, courierPaymentReminder } from "@/lib/dispatch";
import { KitchenOrderTimer } from "./KitchenOrderTimer";
import { computeOrderEta } from "@/lib/order-eta";
import { formatScheduleLabel } from "@/lib/order-schedule";

export function OrderCard({
  store,
  storeSlug,
  order,
  couriers,
  onAdvance,
  onAssignCourier,
  onPrint,
  onCancel,
  appearance,
}: {
  store: Store;
  storeSlug: string;
  order: OrderWithDetails;
  couriers: Courier[];
  onAdvance: () => void;
  onAssignCourier: (courierId: string) => void;
  onPrint: () => void;
  onCancel?: (reason: string) => void;
  appearance?: { night?: boolean; large?: boolean };
}) {
  const [open, setOpen] = useState(order.status === "pending");
  const [needCourier, setNeedCourier] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const courierSelectRef = useRef<HTMLSelectElement>(null);
  const notifiedCourierRef = useRef<string | null>(null);
  const cancelled = orderIsCancelled(order.status);
  const closed = orderIsClosed(order.status);
  const upcoming = nextStatus(order.status);
  const message = whatsappStatusMessage(order, store.name);
  const selectedCourier = couriers.find((courier) => courier.id === order.courier_id);
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const loyalty = buildLoyaltyProfile(getOrdersByStore(store.id), order.customer_phone, store.loyalty);
  const mustPickCourier =
    order.order_type === "delivery" &&
    order.status === "preparing" &&
    !order.courier_id;

  function sendToCourier(courierId: string) {
    const courier = couriers.find((item) => item.id === courierId);
    if (!courier?.phone) return;
    notifiedCourierRef.current = courierId;
    openWhatsAppChat(
      courier.phone,
      courierDispatchMessage(store, storeSlug, { ...order, courier_id: courierId }),
    );
  }

  function changeCourier(nextId: string) {
    if (!nextId) {
      onAssignCourier("");
      return;
    }
    if (order.courier_id && nextId !== order.courier_id) {
      const ok = window.confirm("Trocar o motoboy deste pedido?");
      if (!ok) return;
    }
    onAssignCourier(nextId);
    setNeedCourier(false);
    if (order.status === "preparing" || order.status === "out_for_delivery") {
      sendToCourier(nextId);
    }
  }

  function askForCourier() {
    setOpen(true);
    setNeedCourier(true);
    window.setTimeout(() => courierSelectRef.current?.focus(), 50);
  }

  function tryAdvance() {
    if (mustPickCourier) {
      askForCourier();
      return;
    }
    if (
      order.order_type === "delivery" &&
      order.status === "preparing" &&
      order.courier_id &&
      notifiedCourierRef.current !== order.courier_id
    ) {
      sendToCourier(order.courier_id);
    }
    onAdvance();
  }

  const night = Boolean(appearance?.night);
  const large = Boolean(appearance?.large);
  const card = night ? "bg-zinc-900 text-zinc-100" : "bg-white";
  const muted = night ? "text-zinc-400" : "text-gray-500";
  const hairline = night ? "border-zinc-800" : "border-slate-200";
  const eta = computeOrderEta(store, order);
  const urgentBorder =
    cancelled
      ? "border-red-400"
      : !closed && eta.kitchenUrgency === "late"
        ? "border-red-500"
        : !closed && eta.kitchenUrgency === "warn"
          ? "border-amber-400"
          : order.status === "pending"
            ? "border-amber-400"
            : hairline;

  return (
    <article className={`${card} rounded-xl border-2 overflow-hidden ${urgentBorder}`}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={`w-full text-left flex items-center gap-3 ${large ? "p-4" : "p-3"}`}
      >
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center gap-2">
            <span className={`font-mono font-bold ${large ? "text-xs" : "text-[11px]"} ${muted}`}>
              #{orderNumberLabel(order)}
            </span>
            <span
              className={`font-bold px-2 py-0.5 rounded-full ${large ? "text-xs" : "text-[10px]"} ${
                order.status === "pending"
                  ? "bg-amber-100 text-amber-800"
                  : cancelled
                    ? "bg-red-100 text-red-800"
                    : order.status === "delivered"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-sky-100 text-sky-800"
              }`}
            >
              {orderStatusLabel(order.status, order.order_type)}
            </span>
            {order.scheduled_for ? (
              <span className="font-black px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 text-[10px]">
                Agendado
              </span>
            ) : null}
          </div>
          <div className={`font-bold truncate ${large ? "text-lg" : "text-sm"}`}>
            {order.customer_name}
          </div>
          {order.scheduled_for ? (
            <p className={`font-bold text-violet-700 ${large ? "text-sm" : "text-[11px]"}`}>
              {formatScheduleLabel(order.scheduled_for)}
            </p>
          ) : null}
          <KitchenOrderTimer store={store} order={order} night={night} large={large} />
          <div className={`${large ? "text-xs" : "text-[10px]"} ${muted}`}>
            {loyalty.yearOrders} pedido{loyalty.yearOrders === 1 ? "" : "s"} nesta loja
            {loyalty.enabled && loyalty.tier
              ? ` · ${loyalty.tier === "silver" ? "Prata" : loyalty.tier === "gold" ? "Ouro" : "Diamante"}`
              : ""}
          </div>
          <div className={`${large ? "text-sm" : "text-[11px]"} ${muted} truncate`}>
            {itemCount} {itemCount === 1 ? "item" : "itens"} · {formatCurrency(order.total_amount)}
            {order.order_type === "pickup" ? " · retirada" : order.neighborhood?.name ? ` · ${order.neighborhood.name}` : ""}
          </div>
        </div>
        <ChevronDown className={`size-4 shrink-0 ${muted} ${open ? "rotate-180" : ""}`} />
      </button>

      {!open && upcoming && !cancelled ? (
        <div className={large ? "px-4 pb-4" : "px-3 pb-3"}>
          <button
            type="button"
            onClick={mustPickCourier ? askForCourier : tryAdvance}
            className={`w-full font-black rounded-lg text-slate-950 ${large ? "text-sm py-3" : "text-xs py-2"}`}
            style={{ backgroundColor: store.primary_color }}
          >
            {mustPickCourier
              ? "Escolher motoboy para enviar"
              : statusActionLabel(order.status, order.order_type)}
          </button>
        </div>
      ) : null}

      {open ? (
        <div className={`${large ? "px-4 pb-4" : "px-3 pb-3"} space-y-3 border-t ${hairline}`}>
          <div className={`pt-3 flex flex-wrap items-center gap-2 ${large ? "text-sm" : "text-xs"} ${muted}`}>
            <span>{order.customer_phone}</span>
            <LoyaltyBadge profile={loyalty} store={store} appearance={appearance} />
          </div>
          <div className={`${large ? "text-base" : "text-sm"} space-y-1`}>
            {order.items.map((item) => (
              <div key={item.id}>
                <div className="flex justify-between">
                  <span className="font-medium">
                    {item.quantity}x {item.product_name}
                  </span>
                  <span className="font-bold">{formatCurrency(item.unit_price * item.quantity)}</span>
                </div>
                {item.options_selected_json.length > 0 ? (
                  <div className={`${large ? "text-sm" : "text-xs"} ${muted} pl-2`}>
                    • {item.options_selected_json.map((option) => option.name).join(", ")}
                  </div>
                ) : null}
                {item.observation ? (
                  <div className="text-xs text-amber-700 pl-2">Obs: {item.observation}</div>
                ) : null}
              </div>
            ))}
            {order.notes ? (
              <div className="text-xs bg-amber-50 text-amber-900 rounded-lg p-2">
                Pedido: {order.notes}
              </div>
            ) : null}
            <div className="flex justify-between border-t pt-2 font-black">
              <span>Total</span>
              <span style={{ color: store.primary_color }}>{formatCurrency(order.total_amount)}</span>
            </div>
            <div className={`${large ? "text-sm" : "text-xs"} ${muted}`}>
              {paymentLine(order)}
            </div>
            {paymentBadge(order) ? (
              <div
                className={`text-xs font-black rounded-lg px-2.5 py-2 ${paymentBadge(order)?.tone}`}
              >
                {paymentBadge(order)?.label}
              </div>
            ) : null}
            {cancelled ? (
              <div className="text-xs font-bold rounded-lg px-2.5 py-2 bg-red-50 text-red-800">
                Pedido cancelado
                {order.cancel_reason ? ` · ${order.cancel_reason}` : ""}
              </div>
            ) : null}
            {!cancelled && courierPaymentReminder(order) ? (
              <div className="text-xs font-bold rounded-lg px-2.5 py-2 bg-amber-100 text-amber-950">
                {courierPaymentReminder(order)}
              </div>
            ) : null}
            <div className={`${large ? "text-sm" : "text-xs"} ${muted}`}>
              {order.order_type === "pickup"
                ? "Retirada na loja"
                : `${order.address ?? ""}${order.neighborhood ? ` (${order.neighborhood.name})` : ""}`}
            </div>
            {order.order_type === "delivery" && order.address ? (
              <MapPreview
                compact
                query={fullDeliveryAddress(order.address, order.neighborhood?.name)}
              />
            ) : null}
          </div>

          {order.order_type === "delivery" && !cancelled ? (
            <div>
              <label className={`block font-bold mb-1 ${large ? "text-sm" : "text-xs"} ${night ? "text-zinc-200" : "text-gray-700"}`}>
                Motoboy — pode trocar se escolheu errado
              </label>
              <select
                ref={courierSelectRef}
                value={order.courier_id ?? ""}
                onChange={(event) => changeCourier(event.target.value)}
                className={`w-full border rounded-lg p-2 ${large ? "text-sm" : "text-xs"} ${
                  needCourier
                    ? "border-amber-400 ring-2 ring-amber-300"
                    : night
                      ? "bg-zinc-800 border-zinc-700 text-zinc-100"
                      : "bg-gray-50"
                }`}
              >
                <option value="">Selecione o Motoboy...</option>
                {couriers.map((courier) => (
                  <option key={courier.id} value={courier.id}>
                    {courier.name}
                  </option>
                ))}
              </select>
              {needCourier ? (
                <p className="mt-1 text-[11px] font-bold text-amber-700">
                  Selecione o motoboy para o pedido ir para entrega.
                </p>
              ) : null}
              {selectedCourier?.phone ? (
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className={`${large ? "text-xs" : "text-[11px]"} ${muted}`}>
                    O WhatsApp abre com a mensagem pronta. Só aperte Enviar.
                  </p>
                  <button
                    type="button"
                    onClick={() => sendToCourier(selectedCourier.id)}
                    className="shrink-0 text-[11px] font-bold text-sky-700 underline underline-offset-2"
                  >
                    Mandar de novo
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onPrint}
              className={`font-bold rounded-lg flex items-center justify-center gap-1 ${
                large ? "text-sm py-3" : "text-xs py-2"
              } ${night ? "bg-zinc-800 hover:bg-zinc-700 text-zinc-100" : "bg-slate-100 hover:bg-slate-200 text-slate-800"}`}
            >
              <Printer className="size-4" />
              Imprimir
            </button>
            {upcoming && !cancelled ? (
              <button
                type="button"
                onClick={tryAdvance}
                className={`font-black rounded-lg text-slate-950 ${large ? "text-sm py-3" : "text-xs py-2"}`}
                style={{ backgroundColor: store.primary_color }}
              >
                {mustPickCourier
                  ? "Escolher motoboy para enviar"
                  : statusActionLabel(order.status, order.order_type)}
              </button>
            ) : (
              <div
                className={`text-xs font-bold flex items-center justify-center ${
                  cancelled ? "text-red-700" : "text-emerald-700"
                }`}
              >
                {cancelled ? "Cancelado" : "Concluído"}
              </div>
            )}
          </div>

          {!cancelled && onCancel ? (
            <button
              type="button"
              onClick={() => setConfirmCancel(true)}
              className={`w-full font-bold rounded-lg flex items-center justify-center gap-1 ${
                large ? "text-sm py-3" : "text-xs py-2"
              } ${night ? "bg-red-950 text-red-200 hover:bg-red-900" : "bg-red-50 text-red-700 hover:bg-red-100"}`}
            >
              <XCircle className="size-4" />
              Cancelar pedido
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => openWhatsAppChat(order.customer_phone, message)}
            className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs py-2 rounded-lg flex items-center justify-center gap-1"
          >
            <MessageCircle className="size-4" />
            Avisar no WhatsApp
          </button>
        </div>
      ) : null}

      {confirmCancel ? (
        <ConfirmDialog title="Cancelar este pedido?" onClose={() => setConfirmCancel(false)}>
          <p className="text-sm text-slate-600">
            O pedido #{orderNumberLabel(order)} de {order.customer_name} sai da cozinha e o
            cliente vê como cancelado. Vale para qualquer status, inclusive já entregue.
          </p>
          <label className="block text-xs font-bold text-slate-700">
            Motivo
            <input
              value={cancelReason}
              onChange={(event) => setCancelReason(event.target.value)}
              placeholder="Ex.: falha no sistema"
              className="mt-1 w-full border rounded-lg p-2 text-sm font-medium"
            />
          </label>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setConfirmCancel(false)}
              className="flex-1 text-xs font-bold py-2 rounded-lg bg-slate-100"
            >
              Voltar
            </button>
            <button
              type="button"
              onClick={() => {
                const reason = cancelReason.trim() || "Cancelado pela loja";
                onCancel?.(reason);
                openWhatsAppChat(
                  order.customer_phone,
                  whatsappStatusMessage(
                    { ...order, status: "cancelled", cancel_reason: reason },
                    store.name,
                  ),
                );
                setConfirmCancel(false);
                setCancelReason("");
              }}
              className="flex-1 text-xs font-black py-2 rounded-lg bg-red-600 text-white"
            >
              Confirmar cancelamento
            </button>
          </div>
        </ConfirmDialog>
      ) : null}
    </article>
  );
}

function paymentBadge(order: OrderWithDetails) {
  if (order.payment_status === "paid") {
    return { label: "Pago", tone: "bg-emerald-100 text-emerald-900" };
  }
  if (order.payment_status === "expired") {
    return { label: "Pagamento expirado / recusado", tone: "bg-red-100 text-red-800" };
  }
  if (order.payment_status === "awaiting_delivery") {
    return {
      label: "Aguardando pagamento na entrega",
      tone: "bg-amber-100 text-amber-950",
    };
  }
  if (order.payment_method === "pix") {
    return { label: "Aguardando Pix online", tone: "bg-amber-100 text-amber-950" };
  }
  if (order.payment_method === "card_online") {
    return { label: "Aguardando cartão no site", tone: "bg-amber-100 text-amber-950" };
  }
  if (order.payment_method === "picpay") {
    return { label: "Aguardando PicPay", tone: "bg-amber-100 text-amber-950" };
  }
  return null;
}
