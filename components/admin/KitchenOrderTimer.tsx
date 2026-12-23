"use client";

import { useEffect, useState } from "react";
import {
  computeOrderEta,
  formatCountdown,
  type EtaUrgency,
} from "@/lib/order-eta";
import { orderIsScheduledUpcoming, formatScheduleLabel } from "@/lib/order-schedule";
import { orderIsClosed } from "@/lib/format";
import type { OrderWithDetails, Store } from "@/lib/types";

function urgencyClasses(urgency: EtaUrgency, night: boolean) {
  if (urgency === "late") {
    return night
      ? "bg-red-950 text-red-200 border-red-700"
      : "bg-red-50 text-red-800 border-red-300";
  }
  if (urgency === "warn") {
    return night
      ? "bg-amber-950 text-amber-200 border-amber-700"
      : "bg-amber-50 text-amber-900 border-amber-300";
  }
  return night
    ? "bg-emerald-950 text-emerald-200 border-emerald-800"
    : "bg-emerald-50 text-emerald-900 border-emerald-200";
}

export function KitchenOrderTimer({
  store,
  order,
  night = false,
  large = false,
}: {
  store: Store;
  order: OrderWithDetails;
  night?: boolean;
  large?: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  if (orderIsClosed(order.status)) return null;

  const eta = computeOrderEta(store, order, now);
  if (orderIsScheduledUpcoming(order, now)) {
    return (
      <div
        className={`rounded-lg border px-2.5 py-1.5 ${
          night
            ? "bg-violet-950 text-violet-100 border-violet-700"
            : "bg-violet-50 text-violet-900 border-violet-200"
        } ${large ? "text-sm" : "text-xs"}`}
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-bold uppercase tracking-wide opacity-80">Agendado</span>
          <span className={`font-black ${large ? "text-sm" : "text-xs"}`}>
            {order.scheduled_for ? formatScheduleLabel(order.scheduled_for) : ""}
          </span>
        </div>
        <p className={`mt-0.5 opacity-80 ${large ? "text-xs" : "text-[10px]"}`}>
          Não entra na fila de agora
        </p>
      </div>
    );
  }
  const late = eta.kitchenRemainingMs < 0;
  const label =
    order.status === "out_for_delivery"
      ? late
        ? "Entrega atrasada"
        : "Chegar até"
      : late
        ? "Preparo atrasado"
        : order.status === "pending"
          ? "Aceitar / sair em"
          : "Sair em";

  const clock = formatCountdown(eta.kitchenRemainingMs);
  const sub =
    order.order_type === "delivery"
      ? `Preparo ${eta.prepMinutes} min · entrega ${eta.deliveryMinutes} min`
      : `Preparo ${eta.prepMinutes} min · retirada`;

  return (
    <div
      className={`rounded-lg border px-2.5 py-1.5 ${urgencyClasses(eta.kitchenUrgency, night)} ${
        large ? "text-sm" : "text-xs"
      }`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-bold uppercase tracking-wide opacity-80">{label}</span>
        <span className={`font-mono font-black tabular-nums ${large ? "text-xl" : "text-base"}`}>
          {clock}
        </span>
      </div>
      <p className={`mt-0.5 opacity-80 ${large ? "text-xs" : "text-[10px]"}`}>{sub}</p>
    </div>
  );
}
