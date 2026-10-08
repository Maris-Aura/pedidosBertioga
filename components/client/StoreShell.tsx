"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { CartProvider } from "@/context/CartContext";
import { getStoreBySlug, subscribeDemoDb } from "@/lib/demo-db";
import { startCatalogPolling } from "@/lib/orders-sync";
import { storeAvailability } from "@/lib/store-hours";
import type { Store } from "@/lib/types";
import { StoreMark } from "@/components/ui/StoreMark";
import { SiteCredit } from "@/components/ui/SiteCredit";

export function StoreShell({
  storeSlug,
  children,
}: {
  storeSlug: string;
  children: ReactNode;
}) {
  const [store, setStore] = useState<Store | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const load = () => {
      setStore(getStoreBySlug(storeSlug));
      setReady(true);
    };
    load();
    const current = getStoreBySlug(storeSlug);
    const stopPoll = current ? startCatalogPolling(current.id, load) : undefined;
    const unsub = subscribeDemoDb(load);
    return () => {
      unsub();
      stopPoll?.();
    };
  }, [storeSlug]);

  useEffect(() => {
    if (!store?.name) return;
    document.title = store.name;
  }, [store?.name]);

  if (!ready) {
    return <div className="p-8 text-center text-sm text-gray-500">Carregando loja...</div>;
  }

  if (!store) {
    return (
      <div className="max-w-lg mx-auto mt-20 bg-white p-6 rounded-2xl text-center">
        <h1 className="font-black text-xl">Loja não encontrada</h1>
        <Link href="/" className="text-sm underline mt-3 inline-block">
          Voltar ao início
        </Link>
      </div>
    );
  }

  if (!store.active) {
    return (
      <div className="max-w-lg mx-auto mt-20 bg-white p-6 rounded-2xl text-center">
        <h1 className="font-black text-xl">Loja temporariamente suspensa</h1>
        <p className="text-sm text-gray-500 mt-2">Tente novamente mais tarde.</p>
      </div>
    );
  }

  const availability = storeAvailability(store);

  return (
    <div
      className="min-h-full flex flex-col bg-[#f6f4f1] w-full max-w-full overflow-x-hidden"
      style={{ ["--store-color" as string]: store.primary_color }}
    >
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur border-b border-black/5 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="max-w-4xl mx-auto px-4 py-2.5 flex items-center gap-3">
          <div className="flex flex-col shrink-0 leading-tight">
            <Link href={`/${store.slug}/conta`} className="text-xs font-bold">
              Meus pedidos
            </Link>
            <Link
              href={`/${store.slug}/avaliacoes`}
              className="text-[11px] font-semibold text-slate-500"
            >
              Avaliações
            </Link>
          </div>
          <Link href={`/${store.slug}`} className="flex-1 flex items-center justify-center gap-2 min-w-0">
            <StoreMark store={store} size={28} />
            <span className="font-semibold text-sm truncate">{store.name}</span>
          </Link>
          <span
            className={`text-[11px] font-black uppercase tracking-wide px-2.5 py-1 rounded-full shrink-0 ${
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
      </header>
      <CartProvider store={store}>
        {children}
        <footer className="mt-auto pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <SiteCredit />
        </footer>
      </CartProvider>
    </div>
  );
}
