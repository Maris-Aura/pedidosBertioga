import type { Store } from "@/lib/types";

export type DraftScope = "site" | "kitchen";

const key = (storeId: string, scope: DraftScope) => `pb-store-draft:${scope}:${storeId}`;

function emitDirty() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("pb-dirty", { detail: anyDraftDirty() }));
}

function anyDraftDirty() {
  if (typeof window === "undefined") return false;
  for (let index = 0; index < sessionStorage.length; index += 1) {
    const item = sessionStorage.key(index);
    if (item?.startsWith("pb-store-draft:")) return true;
  }
  return false;
}

export function readStoreDraft(
  storeId: string,
  scope: DraftScope = "site",
): Partial<Store> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(key(storeId, scope));
    if (!raw) return null;
    return JSON.parse(raw) as Partial<Store>;
  } catch {
    return null;
  }
}

export function writeStoreDraft(
  storeId: string,
  patch: Partial<Store>,
  scope: DraftScope = "site",
) {
  if (typeof window === "undefined") return;
  const current = readStoreDraft(storeId, scope) ?? {};
  sessionStorage.setItem(key(storeId, scope), JSON.stringify({ ...current, ...patch }));
  emitDirty();
}

export function clearStoreDraft(storeId: string, scope: DraftScope = "site") {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(key(storeId, scope));
  emitDirty();
}

export function storeDraftDirty(storeId: string, scope: DraftScope = "site") {
  return Boolean(readStoreDraft(storeId, scope));
}

export function isAnyDraftDirty() {
  return anyDraftDirty();
}

export function draftDirtyOnPath(storeId: string, pathname: string | null) {
  if (!pathname) return false;
  if (pathname.includes("/settings")) return storeDraftDirty(storeId, "site");
  if (pathname.includes("/painel")) return storeDraftDirty(storeId, "kitchen");
  return false;
}
