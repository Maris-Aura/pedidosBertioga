"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getActiveStores, subscribeDemoDb } from "@/lib/demo-db";
import { contrastText } from "@/lib/format";
import { SITE_DOMAIN, SITE_NAME } from "@/lib/site";
import { storeAvailability, todayHoursLabel } from "@/lib/store-hours";
import type { Store } from "@/lib/types";
import { SiteCredit } from "@/components/ui/SiteCredit";
import { StoreMark } from "@/components/ui/StoreMark";

export function HomeStores() {
  const [stores, setStores] = useState<Store[]>([]);

  useEffect(() => {
    const load = () => setStores(getActiveStores());
    load();
    return subscribeDemoDb(load);
  }, []);

  return (
    <main className="max-w-3xl mx-auto p-6 space-y-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-[#f6f4f1] min-h-full">
      <div className="bg-white p-6 rounded-3xl shadow-sm">
        <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-slate-400">
          Delivery em Bertioga
        </p>
        <h1 className="text-3xl font-semibold text-slate-900 mt-1">{SITE_NAME}</h1>
        <p className="text-sm text-slate-500 mt-2">
          Escolha a loja e peça pelo cardápio. Cada uma tem seu próprio pedido.
        </p>
        <p className="text-xs text-slate-400 mt-1">{SITE_DOMAIN}</p>
      </div>

      {stores.length === 0 ? (
        <p className="text-sm text-gray-500 text-center py-8">Nenhuma loja disponível.</p>
      ) : (
        <div className="space-y-3">
          {stores.map((store) => {
            const availability = storeAvailability(store);
            const ink = contrastText(store.primary_color);
            return (
              <Link
                key={store.id}
                href={`/${store.slug}`}
                className="bg-white rounded-2xl shadow-sm p-4 flex items-center gap-3"
              >
                <StoreMark store={store} size={56} />
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold text-lg leading-tight">{store.name}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">{todayHoursLabel(store)}</p>
                  <span
                    className={`mt-1.5 inline-flex text-[11px] font-black uppercase tracking-wide px-2 py-0.5 rounded-full ${
                      availability.receiving
                        ? "bg-emerald-500 text-white"
                        : store.paused_high_demand
                          ? "bg-amber-500 text-white"
                          : "bg-red-600 text-white"
                    }`}
                  >
                    {availability.label}
                  </span>
                </div>
                <span
                  className="text-xs font-black px-3 py-1.5 rounded-lg shrink-0"
                  style={{ backgroundColor: store.primary_color, color: ink }}
                >
                  Ver cardápio
                </span>
              </Link>
            );
          })}
        </div>
      )}

      <p className="text-center text-[11px] text-gray-500">
        <Link href="/privacidade" className="underline">
          Privacidade
        </Link>
      </p>
      <SiteCredit />
    </main>
  );
}
