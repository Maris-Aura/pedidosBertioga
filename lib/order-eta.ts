import type { Neighborhood, OrderWithDetails, Store } from "@/lib/types";

export type EtaUrgency = "ok" | "warn" | "late";

export function storePrepMinutes(store: Pick<Store, "prep_minutes">) {
  const value = Number(store.prep_minutes);
  if (!Number.isFinite(value)) return 25;
  return Math.min(180, Math.max(5, Math.round(value)));
}

/** Tempo de entrega do bairro; padrão 20 min se entrega e não configurado. */
export function neighborhoodDeliveryMinutes(
  neighborhood?: Pick<Neighborhood, "delivery_minutes"> | null,
  orderType: "delivery" | "pickup" = "delivery",
) {
  if (orderType !== "delivery") return 0;
  const value = Number(neighborhood?.delivery_minutes);
  if (!Number.isFinite(value) || value < 0) return 20;
  return Math.min(120, Math.round(value));
}

export function orderDeliveryMinutes(order: OrderWithDetails) {
  return neighborhoodDeliveryMinutes(order.neighborhood, order.order_type);
}

export function formatDurationMinutes(totalMinutes: number) {
  const mins = Math.max(0, Math.round(totalMinutes));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Cronômetro mm:ss (ou h:mm:ss). Negativo = atrasado. */
export function formatCountdown(ms: number) {
  const late = ms < 0;
  const abs = Math.abs(ms);
  const totalSec = Math.floor(abs / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  const body = h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  return late ? `+${body}` : body;
}

export function urgencyFromRemaining(remainingMs: number, totalMs: number): EtaUrgency {
  if (remainingMs <= 0) return "late";
  if (totalMs <= 0) return "ok";
  const ratio = remainingMs / totalMs;
  if (ratio <= 0.35) return "warn";
  return "ok";
}

export type OrderEtaSnapshot = {
  prepMinutes: number;
  deliveryMinutes: number;
  totalMinutes: number;
  createdAtMs: number;
  /** Quando o preparo deveria terminar. */
  prepDeadlineMs: number;
  /** Quando o pedido deveria chegar (ou ficar pronto na retirada). */
  arriveDeadlineMs: number;
  /** Deadline que a cozinha deve priorizar agora. */
  kitchenDeadlineMs: number;
  kitchenRemainingMs: number;
  arriveRemainingMs: number;
  prepRemainingMs: number;
  kitchenUrgency: EtaUrgency;
  arriveUrgency: EtaUrgency;
};

export function computeOrderEta(
  store: Pick<Store, "prep_minutes">,
  order: OrderWithDetails,
  nowMs = Date.now(),
): OrderEtaSnapshot {
  const prepMinutes = storePrepMinutes(store);
  const deliveryMinutes = orderDeliveryMinutes(order);
  const totalMinutes =
    order.order_type === "delivery" ? prepMinutes + deliveryMinutes : prepMinutes;
  const createdAtMs = new Date(order.created_at).getTime();
  const scheduledMs = order.scheduled_for ? Date.parse(order.scheduled_for) : Number.NaN;
  const startMs = Number.isFinite(scheduledMs) ? scheduledMs : createdAtMs;
  const prepDeadlineMs = Number.isFinite(scheduledMs)
    ? order.order_type === "delivery"
      ? startMs - deliveryMinutes * 60_000
      : startMs
    : createdAtMs + prepMinutes * 60_000;
  const arriveDeadlineMs = Number.isFinite(scheduledMs)
    ? startMs
    : createdAtMs + totalMinutes * 60_000;
  const kitchenDeadlineMs =
    order.status === "out_for_delivery" ? arriveDeadlineMs : prepDeadlineMs;
  const kitchenWindowMs =
    order.status === "out_for_delivery"
      ? Math.max(1, deliveryMinutes) * 60_000
      : prepMinutes * 60_000;

  const prepRemainingMs = prepDeadlineMs - nowMs;
  const arriveRemainingMs = arriveDeadlineMs - nowMs;
  const kitchenRemainingMs = kitchenDeadlineMs - nowMs;

  return {
    prepMinutes,
    deliveryMinutes,
    totalMinutes,
    createdAtMs,
    prepDeadlineMs,
    arriveDeadlineMs,
    kitchenDeadlineMs,
    kitchenRemainingMs,
    arriveRemainingMs,
    prepRemainingMs,
    kitchenUrgency: urgencyFromRemaining(kitchenRemainingMs, kitchenWindowMs),
    arriveUrgency: urgencyFromRemaining(arriveRemainingMs, totalMinutes * 60_000),
  };
}

export function compareKitchenPriority(
  store: Pick<Store, "prep_minutes">,
  a: OrderWithDetails,
  b: OrderWithDetails,
  nowMs = Date.now(),
) {
  const etaA = computeOrderEta(store, a, nowMs);
  const etaB = computeOrderEta(store, b, nowMs);
  if (etaA.kitchenDeadlineMs !== etaB.kitchenDeadlineMs) {
    return etaA.kitchenDeadlineMs - etaB.kitchenDeadlineMs;
  }
  return etaA.createdAtMs - etaB.createdAtMs;
}

/** Texto para o cliente na tela de status. */
export function customerEtaCopy(
  store: Pick<Store, "prep_minutes">,
  order: OrderWithDetails,
  nowMs = Date.now(),
) {
  if (order.status === "cancelled") {
    return {
      title: "Pedido cancelado",
      detail: order.cancel_reason
        ? `Motivo: ${order.cancel_reason}`
        : "A loja cancelou este pedido.",
    };
  }

  if (order.status === "delivered") {
    return {
      title: "Pedido concluído",
      detail: "Obrigado pela preferência!",
    };
  }

  if (order.scheduled_for && Date.parse(order.scheduled_for) > nowMs + 60_000) {
    const when = new Date(order.scheduled_for).toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    return {
      title: "Pedido agendado",
      detail:
        order.order_type === "delivery"
          ? `Entrega agendada para ${when}.`
          : `Retirada agendada para ${when}.`,
    };
  }

  const eta = computeOrderEta(store, order, nowMs);
  const arriveClock = new Date(eta.arriveDeadlineMs).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (order.order_type === "pickup") {
    if (order.status === "out_for_delivery") {
      return {
        title: "Pronto para retirada",
        detail: "Pode buscar na loja.",
      };
    }
    const left = Math.max(0, Math.ceil(eta.prepRemainingMs / 60_000));
    return {
      title:
        eta.prepRemainingMs <= 0
          ? "Previsão de preparo: já deveria estar pronto"
          : `Previsão de preparo: ~${formatDurationMinutes(left)}`,
      detail: `Retirada aproximada por volta das ${arriveClock} (média de ${eta.prepMinutes} min de preparo).`,
    };
  }

  if (order.status === "out_for_delivery") {
    const left = Math.max(0, Math.ceil(eta.arriveRemainingMs / 60_000));
    return {
      title:
        eta.arriveRemainingMs <= 0
          ? "Entrega a caminho — pode chegar a qualquer momento"
          : `Chegada aproximada: ~${formatDurationMinutes(left)}`,
      detail: `Previsão até ~${arriveClock} (entrega ${eta.deliveryMinutes} min + preparo ${eta.prepMinutes} min).`,
    };
  }

  const left = Math.max(0, Math.ceil(eta.arriveRemainingMs / 60_000));
  return {
    title:
      eta.arriveRemainingMs <= 0
        ? "Pedido um pouco atrasado — a loja já foi avisada pelo painel"
        : `Chegada aproximada: ~${formatDurationMinutes(left)}`,
    detail: `Cerca de ${eta.prepMinutes} min de preparo + ${eta.deliveryMinutes} min de entrega · por volta das ${arriveClock}.`,
  };
}

/** Texto curto no checkout ao escolher bairro. */
export function checkoutEtaHint(
  store: Pick<Store, "prep_minutes">,
  neighborhood: Pick<Neighborhood, "delivery_minutes"> | null | undefined,
  orderType: "delivery" | "pickup",
) {
  const prep = storePrepMinutes(store);
  if (orderType === "pickup") {
    return `Previsão de preparo: cerca de ${prep} min`;
  }
  const delivery = neighborhoodDeliveryMinutes(neighborhood, "delivery");
  const total = prep + delivery;
  return `Chegada aproximada: ~${total} min (${prep} preparo + ${delivery} entrega)`;
}
