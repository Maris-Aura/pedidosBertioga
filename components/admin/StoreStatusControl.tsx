"use client";

import { useEffect, useState } from "react";
import {
  getStoreBySlug,
  patchStore,
  setAcceptingOrders,
  setPausedHighDemand,
  subscribeDemoDb,
} from "@/lib/demo-db";
import type { Store } from "@/lib/types";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  adminStoreStatus,
  getTodaySchedule,
  isWithinWeeklyHours,
  storeAvailability,
} from "@/lib/store-hours";

function statusClass(tone: "open" | "pause" | "closed") {
  if (tone === "open") return "bg-emerald-400 text-slate-950";
  if (tone === "pause") return "bg-amber-400 text-slate-950";
  return "bg-red-500 text-white";
}

export function StoreStatusControl({ store: initial }: { store: Store }) {
  const [store, setStore] = useState(initial);
  const [open, setOpen] = useState(false);
  const [confirmForce, setConfirmForce] = useState(false);

  useEffect(() => {
    const load = () => {
      const next = getStoreBySlug(initial.slug);
      if (!next) return;
      if (next.force_open && isWithinWeeklyHours(next)) {
        patchStore(next.id, { force_open: false });
        setStore({ ...next, force_open: false });
        return;
      }
      setStore(next);
    };
    load();
    const unsub = subscribeDemoDb(load);
    const clock = window.setInterval(load, 30_000);
    return () => {
      unsub();
      window.clearInterval(clock);
    };
  }, [initial.slug, initial.id]);

  const status = adminStoreStatus(store);
  const outsideHours = !isWithinWeeklyHours(store);
  const today = getTodaySchedule(store);
  const hoursHint = today.closed
    ? "a loja não abre hoje"
    : `hoje o horário é ${today.open}–${today.close}`;

  function closeAll() {
    setOpen(false);
    setConfirmForce(false);
  }

  function apply(next: "open" | "pause" | "close") {
    if (next === "open") {
      if (outsideHours) {
        setConfirmForce(true);
        return;
      }
      patchStore(store.id, {
        accepting_orders: true,
        paused_high_demand: false,
        force_open: false,
      });
    } else if (next === "pause") {
      setPausedHighDemand(store.id, true);
    } else {
      setAcceptingOrders(store.id, false);
    }
    closeAll();
  }

  function confirmOpenClosed() {
    patchStore(store.id, {
      accepting_orders: true,
      paused_high_demand: false,
      force_open: true,
    });
    closeAll();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`text-[11px] font-bold px-2.5 py-1.5 rounded-full ${statusClass(status.tone)}`}
      >
        {status.label}
      </button>
      {open && !confirmForce ? (
        <ConfirmDialog title="Status da loja" onClose={closeAll}>
          <p className="text-sm text-gray-600">
            Agora está <strong>{status.label.toLowerCase()}</strong>. O que deseja fazer?
          </p>
          <div className="space-y-2">
            {storeAvailability(store).receiving ? (
              <>
                <button
                  type="button"
                  onClick={() => apply("pause")}
                  className="w-full text-sm font-bold py-2.5 rounded-xl bg-amber-400 text-slate-950"
                >
                  Pausar por alta demanda
                </button>
                <button
                  type="button"
                  onClick={() => apply("close")}
                  className="w-full text-sm font-bold py-2.5 rounded-xl bg-red-500 text-white"
                >
                  Fechar a loja
                </button>
              </>
            ) : null}
            {store.paused_high_demand ? (
              <>
                <button
                  type="button"
                  onClick={() => apply("open")}
                  className="w-full text-sm font-bold py-2.5 rounded-xl bg-emerald-500 text-white"
                >
                  Retomar pedidos
                </button>
                <button
                  type="button"
                  onClick={() => apply("close")}
                  className="w-full text-sm font-bold py-2.5 rounded-xl bg-red-500 text-white"
                >
                  Fechar a loja
                </button>
              </>
            ) : null}
            {!storeAvailability(store).receiving && !store.paused_high_demand ? (
              <>
                <button
                  type="button"
                  onClick={() => apply("open")}
                  className="w-full text-sm font-bold py-2.5 rounded-xl bg-emerald-500 text-white"
                >
                  {outsideHours ? "Abrir agora (fora do horário)" : "Abrir a loja"}
                </button>
                {store.accepting_orders ? (
                  <button
                    type="button"
                    onClick={() => apply("close")}
                    className="w-full text-sm font-bold py-2.5 rounded-xl bg-red-500 text-white"
                  >
                    Fechar a loja
                  </button>
                ) : null}
              </>
            ) : null}
            <button
              type="button"
              onClick={closeAll}
              className="w-full text-sm font-bold py-2.5 rounded-xl bg-slate-100"
            >
              Cancelar
            </button>
          </div>
        </ConfirmDialog>
      ) : null}
      {confirmForce ? (
        <ConfirmDialog title="Abrir fora do horário?" onClose={closeAll}>
          <p className="text-sm text-gray-600">
            {hoursHint.charAt(0).toUpperCase() + hoursHint.slice(1)}. Os clientes vão
            poder pedir como se a loja estivesse aberta. Confirma?
          </p>
          <div className="space-y-2">
            <button
              type="button"
              onClick={confirmOpenClosed}
              className="w-full text-sm font-bold py-2.5 rounded-xl bg-emerald-500 text-white"
            >
              Sim, abrir a loja agora
            </button>
            <button
              type="button"
              onClick={closeAll}
              className="w-full text-sm font-bold py-2.5 rounded-xl bg-slate-100"
            >
              Cancelar
            </button>
          </div>
        </ConfirmDialog>
      ) : null}
    </>
  );
}
