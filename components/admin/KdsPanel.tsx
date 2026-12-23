"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  assignCourier,
  createTestDeliveryOrder,
  getOrdersByStore,
  getStoreCatalog,
  subscribeDemoDb,
  cancelOrder,
  updateOrderStatus,
} from "@/lib/demo-db";
import { alertNewKitchenOrder, kitchenAudioReady, notifyNewKitchenOrder, requestKitchenNotifications, unlockKitchenAudio } from "@/lib/audio";
import { kitchenNeedsAttention, kitchenShouldSeeOrder, kitchenVisibleOrders } from "@/lib/order-ready";
import { KDS_ACTIVE_STATUSES, nextStatus, orderIsClosed } from "@/lib/format";
import type { OrderStatus, OrderWithDetails, StoreCatalog } from "@/lib/types";
import {
  storeAutoPrintOrders,
  storePrinterCopies,
  storePrinterPaperWidth,
  type PrinterPaperWidth,
} from "@/lib/store-printer";
import {
  reconnectUsbPrinter,
  tryPrintOrderUsb,
  usbPrinterConnected,
  usbPrinterRemembered,
  webSerialSupported,
} from "@/lib/usb-printer";
import { SoundAlert } from "./SoundAlert";
import { OrderCard } from "./OrderCard";
import { ThermalReceipt } from "./ThermalReceipt";
import { UsbPrinterConnectButton } from "./UsbPrinterConnectButton";
import { startOrdersPolling } from "@/lib/orders-sync";
import { SITE_DOMAIN } from "@/lib/site";

export function KdsPanel({ storeSlug }: { storeSlug: string }) {
  const [catalog, setCatalog] = useState<StoreCatalog | null>(null);
  const [orders, setOrders] = useState<OrderWithDetails[]>([]);
  const [alarmOn, setAlarmOn] = useState(false);
  const [printOrder, setPrintOrder] = useState<OrderWithDetails | null>(null);
  const [receiptWidth, setReceiptWidth] = useState<PrinterPaperWidth>("80mm");
  const [printCopies, setPrintCopies] = useState(1);
  const [showArchived, setShowArchived] = useState(false);
  const [audioReady, setAudioReady] = useState(false);
  const [printHint, setPrintHint] = useState<string | null>(null);
  const seenIds = useRef<Set<string>>(new Set());
  const printedIds = useRef<Set<string>>(new Set());
  const acceptedIds = useRef<Set<string>>(new Set());
  const statusById = useRef<Map<string, OrderStatus>>(new Map());
  const initialized = useRef(false);
  const printQueue = useRef<OrderWithDetails[]>([]);
  const reminderRef = useRef<number | null>(null);

  useEffect(() => {
    setAudioReady(kitchenAudioReady());
  }, []);

  useEffect(() => {
    if (!catalog?.store) return;
    setReceiptWidth(storePrinterPaperWidth(catalog.store));
    setPrintCopies(storePrinterCopies(catalog.store));
  }, [catalog?.store]);

  async function print(
    order: OrderWithDetails,
    width: PrinterPaperWidth = receiptWidth,
    force = false,
  ) {
    if (!force && printedIds.current.has(order.id)) return;
    printedIds.current.add(order.id);
    const copies = catalog ? storePrinterCopies(catalog.store) : printCopies;
    setReceiptWidth(width);
    setPrintCopies(copies);
    setPrintOrder(order);

    if (catalog?.store) {
      const viaUsb = await tryPrintOrderUsb(catalog.store, order);
      if (viaUsb) {
        setPrintHint("Comanda enviada para a impressora USB.");
        window.setTimeout(() => setPrintHint(null), 4000);
        return;
      }
    }

    // Fallback só se USB não estiver conectada (impressoras com spooler do Windows).
    const delay = catalog?.store.print_delay_ms ?? 400;
    document.documentElement.style.setProperty("--receipt-width", width);
    window.setTimeout(() => window.print(), delay);
  }

  function enqueuePrint(order: OrderWithDetails) {
    if (printedIds.current.has(order.id)) return;
    // USB RAW não depende do desbloqueio de áudio.
    if (usbPrinterConnected() || usbPrinterRemembered() || audioReady) {
      void print(order);
      return;
    }
    printQueue.current.push(order);
  }

  useEffect(() => {
    const load = () => {
      const data = getStoreCatalog(storeSlug);
      setCatalog(data);
      if (!data) return;
      const nextOrders = kitchenVisibleOrders(getOrdersByStore(data.store.id));
      setOrders(nextOrders);

      const live = nextOrders.filter((order) => !orderIsClosed(order.status));
      if (!initialized.current) {
        live.forEach((order) => {
          seenIds.current.add(order.id);
          statusById.current.set(order.id, order.status);
          if (order.status !== "pending") acceptedIds.current.add(order.id);
        });
        initialized.current = true;
        if (live.some((order) => kitchenNeedsAttention(order))) setAlarmOn(true);
        return;
      }

      const newcomers = live.filter((order) => !seenIds.current.has(order.id));
      newcomers.forEach((order) => seenIds.current.add(order.id));
      const hasPending = live.some((order) => kitchenNeedsAttention(order));
      const autoAccept = Boolean(data.store.auto_accept_orders);
      const autoPrint = storeAutoPrintOrders(data.store);

      if (newcomers.some((order) => kitchenNeedsAttention(order))) {
        setAlarmOn(true);
        if (audioReady) {
          alertNewKitchenOrder(data.store);
        } else {
          notifyNewKitchenOrder(data.store.name, window.location.href);
        }
        if (!hasPending || autoAccept) {
          window.setTimeout(() => setAlarmOn(false), 8000);
        }
      } else if (!hasPending || autoAccept) {
        setAlarmOn(false);
      } else {
        setAlarmOn(true);
      }

      for (const order of newcomers) {
        if (autoAccept && order.status === "pending") {
          if (acceptedIds.current.has(order.id)) continue;
          acceptedIds.current.add(order.id);
          const updated = updateOrderStatus(order.id, "preparing");
          if (updated && autoPrint) enqueuePrint(updated);
          statusById.current.set(order.id, "preparing");
          continue;
        }
        statusById.current.set(order.id, order.status);
        if (autoPrint && order.status === "preparing") {
          enqueuePrint(order);
        }
      }

      for (const order of live) {
        const previous = statusById.current.get(order.id);
        statusById.current.set(order.id, order.status);
        if (previous === "pending" && order.status === "preparing" && autoPrint) {
          enqueuePrint(order);
        }
      }
    };

    load();
    const data = getStoreCatalog(storeSlug);
    const stopPoll = data ? startOrdersPolling(data.store.id, load) : undefined;
    const unsub = subscribeDemoDb(load);
    return () => {
      unsub();
      stopPoll?.();
    };
  }, [storeSlug, audioReady]);

  const pendingCount = orders.filter((order) => kitchenNeedsAttention(order)).length;
  const autoAccept = Boolean(catalog?.store.auto_accept_orders);
  const kitchenSound = catalog?.store.kitchen_sound ?? "sirene";
  const kitchenBeeps = catalog?.store.kitchen_beeps ?? 3;
  const storeId = catalog?.store.id;

  useEffect(() => {
    if (reminderRef.current) {
      window.clearTimeout(reminderRef.current);
      reminderRef.current = null;
    }
    if (!storeId || !audioReady || autoAccept || pendingCount === 0) return;

    const tick = () => {
      reminderRef.current = window.setTimeout(() => {
        const stillPending = getOrdersByStore(storeId).some((order) =>
          kitchenNeedsAttention(order),
        );
        if (!stillPending) return;
        if (catalog?.store) alertNewKitchenOrder(catalog.store);
        setAlarmOn(true);
        tick();
      }, 5 * 60 * 1000);
    };
    tick();

    return () => {
      if (reminderRef.current) window.clearTimeout(reminderRef.current);
      reminderRef.current = null;
    };
  }, [storeId, audioReady, autoAccept, pendingCount, kitchenSound, kitchenBeeps]);

  function advance(order: OrderWithDetails) {
    const upcoming = nextStatus(order.status);
    if (!upcoming) return;
    if (
      order.order_type === "delivery" &&
      upcoming === "out_for_delivery" &&
      !order.courier_id
    ) {
      return;
    }
    const updated = updateOrderStatus(order.id, upcoming);
    if (order.status === "pending") setAlarmOn(false);
    if (upcoming === "preparing" && catalog && storeAutoPrintOrders(catalog.store) && updated) {
      enqueuePrint(updated);
    }
  }

  function cancel(order: OrderWithDetails, reason: string) {
    cancelOrder(order.id, reason);
    if (order.status === "pending") setAlarmOn(false);
  }

  async function enableKitchen() {
    const ok = await unlockKitchenAudio();
    setAudioReady(ok);
    await requestKitchenNotifications();
    if (webSerialSupported() && usbPrinterRemembered()) {
      await reconnectUsbPrinter();
    }
    if (ok && catalog) {
      const pending = getOrdersByStore(catalog.store.id).some((order) =>
        kitchenNeedsAttention(order),
      );
      if (pending && !catalog.store.auto_accept_orders) {
        alertNewKitchenOrder(catalog.store);
        setAlarmOn(true);
      }
    }
    const queued = printQueue.current.splice(0);
    queued.forEach((order) => void print(order));
  }

  const columns = useMemo(() => {
    const map: Record<OrderStatus, OrderWithDetails[]> = {
      pending: [],
      preparing: [],
      out_for_delivery: [],
      delivered: [],
      cancelled: [],
    };
    for (const order of orders) {
      const bucket = map[order.status] ?? map.cancelled;
      bucket.push(order);
    }
    // Pedidos de agora primeiro; agendados depois, pelo horário marcado.
    (["pending", "preparing", "out_for_delivery", "delivered", "cancelled"] as const).forEach((status) => {
      map[status].sort((a, b) => {
        const aAt = a.scheduled_for ? Date.parse(a.scheduled_for) : Date.parse(a.created_at);
        const bAt = b.scheduled_for ? Date.parse(b.scheduled_for) : Date.parse(b.created_at);
        return aAt - bAt;
      });
    });
    return map;
  }, [orders]);

  if (!catalog) {
    return <p className="p-6">Loja não encontrada.</p>;
  }

  const night = Boolean(catalog.store.kitchen_night);
  const tv = Boolean(catalog.store.kitchen_tv);
  const muted = night ? "text-zinc-400" : "text-gray-500";
  const title = night ? "text-white" : "text-slate-900";
  const panel = night ? "bg-zinc-900 border-zinc-800" : "bg-white border";

  return (
    <div
      className={`${tv ? "max-w-none px-4" : "max-w-6xl mx-auto px-4"} py-4 space-y-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]`}
    >
      {!audioReady ? (
        <button
          type="button"
          onClick={() => void enableKitchen()}
          className="w-full bg-slate-900 text-white font-black py-3 rounded-xl"
        >
          Ativar som, notificações e impressora da cozinha
        </button>
      ) : (
        <div className="flex flex-wrap gap-2 items-center">
          <UsbPrinterConnectButton compact />
        </div>
      )}

      <SoundAlert visible={alarmOn} />

      <div>
        <h1 className={`${tv ? "text-3xl" : "text-2xl"} font-black ${title}`}>
          Pedidos da cozinha
        </h1>
        <p className={`text-xs ${muted}`}>
          {catalog.store.name} · pedidos na ordem de chegada · o cronômetro marca atraso
          {catalog.store.auto_accept_orders ? " · aceite automático ligado" : ""}
          {storeAutoPrintOrders(catalog.store) ? " · impressão automática ligada" : ""}
        </p>
        {!tv &&
        typeof window !== "undefined" &&
        window.location.hostname.replace(/^www\./, "") !== SITE_DOMAIN ? (
          <button
            type="button"
            onClick={() => createTestDeliveryOrder(storeSlug)}
            className={`mt-2 text-xs font-bold px-3 py-1.5 rounded-lg border ${panel}`}
          >
            Criar pedido teste
          </button>
        ) : null}
      </div>

      {orders.filter((order) => !orderIsClosed(order.status)).length === 0 ? (
        <div className={`${panel} rounded-xl p-8 text-center text-sm ${muted}`}>
          Nenhum pedido em andamento. Deixe esta tela aberta para ouvir o alarme.
        </div>
      ) : (
        <div className={`grid grid-cols-1 md:grid-cols-3 gap-4 items-start ${tv ? "lg:gap-6" : ""}`}>
          {KDS_ACTIVE_STATUSES.map((status) => (
            <section key={status} className="space-y-3">
              <h2
                className={`${tv ? "text-sm" : "text-xs"} font-black uppercase tracking-wide ${muted} ${panel} rounded-lg px-3 py-2`}
              >
                {status === "pending"
                  ? "Aguardando"
                  : status === "preparing"
                    ? "Em produção"
                    : "Entrega / Retirada"}{" "}
                · {columns[status].length}
              </h2>
              {columns[status].map((order) => (
                <OrderCard
                  key={order.id}
                  store={catalog.store}
                  storeSlug={storeSlug}
                  order={order}
                  couriers={catalog.couriers}
                  appearance={{
                    night,
                    large: Boolean(catalog.store.kitchen_large_font || tv),
                  }}
                  onAdvance={() => advance(order)}
                  onAssignCourier={(courierId) => assignCourier(order.id, courierId || null)}
                  onPrint={() => void print(order, receiptWidth, true)}
                  onCancel={(reason) => cancel(order, reason)}
                />
              ))}
            </section>
          ))}
        </div>
      )}

      {tv ? null : (
        <div className="space-y-2">
          <UsbPrinterConnectButton />
          {printHint ? (
            <p className="text-[11px] font-bold text-emerald-700">{printHint}</p>
          ) : null}
          <p className={`text-[11px] ${muted}`}>
            Som, vias e largura: menu <strong>Painel</strong>. Com USB conectada, a
            comanda sai direto (ESC/POS), sem janela do Windows.
          </p>
        </div>
      )}

      {!tv && columns.delivered.length + columns.cancelled.length > 0 ? (
        <section>
          <button
            type="button"
            onClick={() => setShowArchived((value) => !value)}
            className={`text-xs font-bold ${muted}`}
          >
            {showArchived ? "▾" : "▸"} Arquivados (
            {columns.delivered.length + columns.cancelled.length})
          </button>
          {showArchived ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
              {[...columns.cancelled, ...columns.delivered].map((order) => (
                <OrderCard
                  key={order.id}
                  store={catalog.store}
                  storeSlug={storeSlug}
                  order={order}
                  couriers={catalog.couriers}
                  onAdvance={() => advance(order)}
                  onAssignCourier={(courierId) => assignCourier(order.id, courierId || null)}
                  appearance={{
                    night,
                    large: Boolean(catalog.store.kitchen_large_font),
                  }}
                  onPrint={() => void print(order, receiptWidth, true)}
                  onCancel={(reason) => cancel(order, reason)}
                />
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {printOrder ? (
        <ThermalReceipt
          store={catalog.store}
          order={printOrder}
          width={receiptWidth}
          copies={printCopies}
        />
      ) : null}
    </div>
  );
}
