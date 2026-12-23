"use client";

import { useEffect, useRef, useState } from "react";
import {
  getOrdersByStore,
  getStoreBySlug,
  subscribeDemoDb,
} from "@/lib/demo-db";
import {
  alertNewKitchenOrder,
  kitchenAudioReady,
  notifyNewKitchenOrder,
  requestKitchenNotifications,
  resumeKitchenAudio,
  startKitchenKeepAlive,
  stopKitchenKeepAlive,
  unlockKitchenAudio,
} from "@/lib/audio";
import { kitchenShouldSeeOrder } from "@/lib/order-ready";
import { orderIsClosed } from "@/lib/format";
import { storeIsReceivingOrders } from "@/lib/store-hours";
import { startOrdersPolling } from "@/lib/orders-sync";

function seenKey(storeId: string) {
  return `pb-kitchen-seen:${storeId}`;
}

function readSeen(storeId: string) {
  try {
    const raw = sessionStorage.getItem(seenKey(storeId));
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set<string>();
  }
}

function writeSeen(storeId: string, ids: Set<string>) {
  sessionStorage.setItem(seenKey(storeId), JSON.stringify([...ids]));
}

export function KitchenOrderWatcher({ storeSlug }: { storeSlug: string }) {
  const [audioReady, setAudioReady] = useState(false);
  const [storeOpen, setStoreOpen] = useState(false);
  const seen = useRef<Set<string>>(new Set());
  const initialized = useRef(false);

  useEffect(() => {
    setAudioReady(kitchenAudioReady());
    void requestKitchenNotifications();
  }, []);

  useEffect(() => {
    const unlock = () => {
      void unlockKitchenAudio().then((ok) => {
        if (!ok) return;
        setAudioReady(true);
        const current = getStoreBySlug(storeSlug);
        if (current?.kitchen_background_sound !== false) startKitchenKeepAlive();
        if (
          current &&
          getOrdersByStore(current.id).some(
            (order) => kitchenShouldSeeOrder(order) && order.status === "pending",
          )
        ) {
          alertNewKitchenOrder(current);
        }
      });
      void requestKitchenNotifications();
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, [storeSlug]);

  useEffect(() => {
    initialized.current = false;
    const store = getStoreBySlug(storeSlug);
    if (!store) return;
    if (!initialized.current) {
      seen.current = readSeen(store.id);
      const live = getOrdersByStore(store.id).filter(
        (order) => kitchenShouldSeeOrder(order) && !orderIsClosed(order.status),
      );
      live.forEach((order) => seen.current.add(order.id));
      writeSeen(store.id, seen.current);
      initialized.current = true;
    }

    const check = () => {
      const current = getStoreBySlug(storeSlug);
      if (!current) return;
      setStoreOpen(storeIsReceivingOrders(current));
      const live = getOrdersByStore(current.id).filter(
        (order) => kitchenShouldSeeOrder(order) && !orderIsClosed(order.status),
      );
      const newcomers = live.filter((order) => !seen.current.has(order.id));
      newcomers.forEach((order) => seen.current.add(order.id));
      if (newcomers.length > 0) {
        writeSeen(current.id, seen.current);
        // Popup no mobile mesmo sem som desbloqueado (aba em segundo plano).
        if (kitchenAudioReady()) {
          resumeKitchenAudio();
          alertNewKitchenOrder(current);
        } else {
          notifyNewKitchenOrder(current.name, window.location.href);
        }
      }
    };

    check();
    const stopPoll = startOrdersPolling(store.id, check);
    const unsub = subscribeDemoDb(check);
    const keep = window.setInterval(() => {
      resumeKitchenAudio();
      check();
    }, 8000);
    return () => {
      unsub();
      stopPoll();
      window.clearInterval(keep);
      stopKitchenKeepAlive();
    };
  }, [storeSlug]);

  useEffect(() => {
    const current = getStoreBySlug(storeSlug);
    const background = current?.kitchen_background_sound !== false;
    if (audioReady && storeOpen && background) startKitchenKeepAlive();
    if (!storeOpen) stopKitchenKeepAlive();
  }, [audioReady, storeOpen, storeSlug]);

  if (audioReady) {
    if (!storeOpen) return null;
    return (
      <p className="text-[11px] font-bold text-center py-1.5 bg-emerald-600 text-white">
        Loja aberta · o som de pedido novo tenta tocar mesmo em outra aba. Deixe este
        app aberto.
      </p>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        void unlockKitchenAudio().then((ok) => {
          if (ok) {
            setAudioReady(true);
            startKitchenKeepAlive();
          }
        });
        void requestKitchenNotifications();
      }}
      className="w-full bg-amber-400 text-slate-950 text-xs font-black py-2"
    >
      Ativar som: avisa e fala “um novo pedido” mesmo em outra aba
    </button>
  );
}
