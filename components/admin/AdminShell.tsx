"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  demoLogout,
  ensureLocalStores,
  getStoreBySlug,
  mergeRemoteStore,
  seedStoreIdForSlug,
  subscribeDemoDb,
} from "@/lib/demo-db";
import type { Store } from "@/lib/types";
import type { StoreSnapshot } from "@/lib/remote-store";
import { StoreMark } from "@/components/ui/StoreMark";
import { StoreStatusControl } from "@/components/admin/StoreStatusControl";
import { KitchenOrderWatcher } from "@/components/admin/KitchenOrderWatcher";
import { AdminInstallButton } from "@/components/pwa/AdminInstallButton";
import { AdminManifestLink } from "@/components/pwa/AdminManifestLink";
import { draftDirtyOnPath } from "@/lib/admin-draft";
import { pullStoreState, startCatalogPolling, startOrdersPolling } from "@/lib/orders-sync";

export function AdminShell({
  storeSlug,
  children,
}: {
  storeSlug: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [store, setStore] = useState<Store | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let stopOrders: (() => void) | undefined;
    let stopCatalog: (() => void) | undefined;

    const load = () => {
      try {
        ensureLocalStores();
        setStore(getStoreBySlug(storeSlug));
      } catch {
        setStore(null);
      }
    };

    load();
    const unsub = subscribeDemoDb(load);

    void (async () => {
      ensureLocalStores();
      load();

      const ids = new Set<string>();
      const local = getStoreBySlug(storeSlug);
      if (local?.id) ids.add(local.id);
      const seedId = seedStoreIdForSlug(storeSlug);
      if (seedId) ids.add(seedId);

      try {
        const response = await fetch("/api/auth/session", { credentials: "include" });
        if (response.ok) {
          const data = (await response.json()) as {
            storeId?: string | null;
            store?: { id: string; slug: string } | null;
            snapshot?: StoreSnapshot | null;
          };
          if (data.storeId) ids.add(data.storeId);
          if (data.snapshot?.stores?.length) {
            mergeRemoteStore(data.snapshot);
          }
          // Se a sessão é de outra loja (slug diferente), ainda assim tenta pelo seed da URL.
          if (data.store?.slug && data.store.slug !== storeSlug && data.storeId) {
            // ok — ids já inclui storeId; seed da URL também
          }
        }
      } catch {
        // segue com seed/local
      }

      for (const id of ids) {
        try {
          await pullStoreState(id);
        } catch {
          // ignore
        }
      }

      if (cancelled) return;
      ensureLocalStores();
      load();
      const current = getStoreBySlug(storeSlug);
      if (!current) {
        setFailed(true);
        return;
      }
      setFailed(false);
      // Pedidos a cada 15s; catálogo a cada 90s (leve + 304). Não misturar os dois no mesmo ciclo.
      stopOrders = startOrdersPolling(current.id, load);
      stopCatalog = startCatalogPolling(current.id, load);
    })();

    const timeout = window.setTimeout(() => {
      if (!cancelled && !getStoreBySlug(storeSlug)) setFailed(true);
    }, 10000);

    return () => {
      cancelled = true;
      unsub();
      stopOrders?.();
      stopCatalog?.();
      window.clearTimeout(timeout);
    };
  }, [storeSlug]);

  function confirmLeave(event: {
    preventDefault: () => void;
    currentTarget: EventTarget & { getAttribute: (name: string) => string | null };
  }) {
    const leavingEdit = Boolean(store && draftDirtyOnPath(store.id, pathname));
    if (!leavingEdit) return;
    const href = event.currentTarget.getAttribute("href");
    if (href && pathname === href) return;
    const ok = window.confirm(
      "Há alterações não salvas. Se sair sem salvar, pode perder o que já fez. Sair mesmo assim?",
    );
    if (!ok) event.preventDefault();
  }

  if (!store) {
    if (failed) {
      return (
        <div className="p-6 space-y-3 max-w-md mx-auto text-center">
          <p className="text-sm font-bold text-slate-900">Não deu para abrir o painel nesta loja.</p>
          <p className="text-xs text-gray-500">
            Confira se a URL está certa (ex.: /acai/admin). Depois entre de novo com internet
            e toque em tentar de novo.
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                setFailed(false);
                window.location.reload();
              }}
              className="bg-slate-900 text-white text-sm font-bold py-2.5 rounded-xl"
            >
              Tentar de novo
            </button>
            <Link
              href={`/${storeSlug}/admin/login`}
              className="text-sm font-bold underline text-slate-700"
            >
              Ir para o login
            </Link>
          </div>
        </div>
      );
    }
    return <p className="p-6 text-sm text-gray-500">Carregando painel...</p>;
  }

  const onKitchen = pathname?.includes("/painel");
  const onSettings = pathname?.includes("/settings");
  const onCouriers = pathname?.includes("/couriers");
  const onDashboard = pathname?.includes("/dashboard");
  const onOrders = !onSettings && !onCouriers && !onDashboard && !onKitchen;
  const night = Boolean(store.kitchen_night);
  const large = Boolean(store.kitchen_large_font || store.kitchen_tv);

  return (
    <div
      className={`min-h-screen ${night ? "bg-zinc-950 text-zinc-100" : "bg-gray-100"} ${
        large ? "text-[17px]" : ""
      }`}
    >
      <header
        className={`text-white px-3 py-2.5 sticky top-0 z-50 pt-[max(0.625rem,env(safe-area-inset-top))] ${
          night ? "bg-black" : "bg-slate-900"
        }`}
      >
        <div
          className={`${store.kitchen_tv ? "max-w-none px-2" : "max-w-5xl"} mx-auto flex flex-wrap items-center justify-between gap-2`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <StoreMark store={store} size={32} />
            <div className="min-w-0">
              <div className="font-bold text-sm truncate">{store.name}</div>
              <div className="text-[11px] text-slate-400">Painel da cozinha</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <AdminManifestLink storeSlug={storeSlug} />
            <AdminInstallButton storeSlug={storeSlug} compact />
            <StoreStatusControl store={store} />
            <Link
              href={`/${storeSlug}/admin`}
              onClick={confirmLeave}
              className={`text-xs px-3 py-1.5 rounded-lg font-bold ${
                onOrders ? "bg-white text-slate-900" : "bg-slate-800 hover:bg-slate-700"
              }`}
            >
              Pedidos
            </Link>
            {store.kitchen_tv ? null : (
              <>
                <Link
                  href={`/${storeSlug}/admin/dashboard`}
                  onClick={confirmLeave}
                  className={`text-xs px-3 py-1.5 rounded-lg font-bold ${
                    onDashboard ? "bg-white text-slate-900" : "bg-slate-800 hover:bg-slate-700"
                  }`}
                >
                  Dashboard
                </Link>
                <Link
                  href={`/${storeSlug}/admin/couriers`}
                  onClick={confirmLeave}
                  className={`text-xs px-3 py-1.5 rounded-lg font-bold ${
                    onCouriers ? "bg-white text-slate-900" : "bg-slate-800 hover:bg-slate-700"
                  }`}
                >
                  Planilha
                </Link>
                <Link
                  href={`/${storeSlug}/admin/settings`}
                  onClick={confirmLeave}
                  className={`text-xs px-3 py-1.5 rounded-lg font-bold ${
                    onSettings ? "bg-white text-slate-900" : "bg-slate-800 hover:bg-slate-700"
                  }`}
                >
                  Site
                </Link>
              </>
            )}
            <Link
              href={`/${storeSlug}/admin/painel`}
              onClick={confirmLeave}
              className={`text-xs px-3 py-1.5 rounded-lg font-bold ${
                onKitchen ? "bg-white text-slate-900" : "bg-slate-800 hover:bg-slate-700"
              }`}
            >
              Painel
            </Link>
            <button
              type="button"
              onClick={() => {
                if (store && draftDirtyOnPath(store.id, pathname)) {
                  const ok = window.confirm(
                    "Há alterações não salvas. Se sair sem salvar, pode perder o que já fez. Sair mesmo assim?",
                  );
                  if (!ok) return;
                }
                demoLogout();
                router.push(`/${storeSlug}/admin/login`);
              }}
              className="text-xs bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg font-bold"
            >
              Sair
            </button>
          </div>
        </div>
      </header>
      <KitchenOrderWatcher storeSlug={storeSlug} />
      {children}
    </div>
  );
}
