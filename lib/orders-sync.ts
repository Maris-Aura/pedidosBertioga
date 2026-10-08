import { isRecentCatalogWrite, mergeRemoteOrders, mergeRemoteStore } from "@/lib/demo-db";
import type { OrderWithDetails } from "@/lib/types";
import type { StoreSnapshot } from "@/lib/remote-store";

const catalogUpdatedAt = new Map<string, string>();
const catalogHydrated = new Set<string>();

async function getJson<T>(url: string, init?: RequestInit): Promise<T | null | "not-modified"> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return null;
  try {
    const response = await fetch(url, init);
    if (response.status === 304) return "not-modified";
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function pullStoreOrders(storeId: string) {
  const data = await getJson<{ orders?: OrderWithDetails[] }>(
    `/api/orders?storeId=${encodeURIComponent(storeId)}`,
    { credentials: "include" },
  );
  if (data && data !== "not-modified" && data.orders) mergeRemoteOrders(data.orders);
}

export async function pullOrdersByPhone(storeId: string, phone: string) {
  const data = await getJson<{ orders?: OrderWithDetails[] }>(
    `/api/orders?storeId=${encodeURIComponent(storeId)}&phone=${encodeURIComponent(phone.replace(/\D/g, ""))}`,
  );
  if (data && data !== "not-modified" && data.orders) mergeRemoteOrders(data.orders);
}

export async function pullStoreState(
  storeId: string,
  options?: { lite?: boolean; forceFull?: boolean; migrate?: boolean },
) {
  if (isRecentCatalogWrite(storeId)) return;
  const since = catalogUpdatedAt.get(storeId) || "";
  const useLite =
    Boolean(options?.lite) ||
    (catalogHydrated.has(storeId) && !options?.forceFull);
  const params = new URLSearchParams({ storeId });
  if (since && useLite) params.set("since", since);
  if (useLite) params.set("lite", "1");
  if (!useLite && (options?.migrate || !catalogHydrated.has(storeId))) {
    params.set("migrate", "1");
  }

  const data = await getJson<{
    data?: StoreSnapshot | null;
    updatedAt?: string | null;
  }>(`/api/store-state?${params.toString()}`, { credentials: "include" });

  if (data === "not-modified") return;
  if (isRecentCatalogWrite(storeId)) return;
  if (!data?.data) return;

  mergeRemoteStore(data.data);
  if (data.updatedAt) catalogUpdatedAt.set(storeId, data.updatedAt);
  catalogHydrated.add(storeId);
}

export async function pullOrderById(orderId: string) {
  const data = await getJson<{ order?: OrderWithDetails }>(
    `/api/orders/${encodeURIComponent(orderId)}`,
  );
  if (data && data !== "not-modified" && data.order) {
    mergeRemoteOrders([data.order]);
    return data.order;
  }
  return null;
}

function startPolling(tick: () => Promise<void>, ms: number) {
  const run = () => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    void tick().catch(() => undefined);
  };
  run();
  const onOnline = () => run();
  const onVisible = () => {
    if (document.visibilityState === "visible") run();
  };
  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onVisible);
  const timer = window.setInterval(() => {
    if (navigator.onLine) run();
  }, ms);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("online", onOnline);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/** Só pedidos — sem baixar o catálogo (fotos) a cada ciclo. */
export function startOrdersPolling(storeId: string, onChange?: () => void) {
  return startPolling(async () => {
    await pullStoreOrders(storeId);
    onChange?.();
  }, 15_000);
}

/** Catálogo completo na 1ª vez; depois leve + 304 se nada mudou. */
export function startCatalogPolling(storeId: string, onChange?: () => void) {
  return startPolling(async () => {
    await pullStoreState(storeId, { lite: catalogHydrated.has(storeId) });
    onChange?.();
  }, 90_000);
}
