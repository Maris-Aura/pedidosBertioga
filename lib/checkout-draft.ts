import type { OrderType } from "@/lib/types";

export type CheckoutDraft = {
  name: string;
  phone: string;
  orderType: OrderType;
  neighborhoodId: string | null;
  street: string;
  number: string;
  complement: string;
};

function draftKey(storeSlug: string) {
  return `pb-checkout-draft:${storeSlug}`;
}

function readRaw(storeSlug: string) {
  if (typeof window === "undefined") return null;
  const key = draftKey(storeSlug);
  try {
    return sessionStorage.getItem(key) || localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeRaw(storeSlug: string, value: string) {
  if (typeof window === "undefined") return;
  const key = draftKey(storeSlug);
  try {
    localStorage.setItem(key, value);
    sessionStorage.setItem(key, value);
  } catch {
    /* private mode */
  }
}

export function saveCheckoutDraft(storeSlug: string, draft: CheckoutDraft) {
  const previous = readCheckoutDraft(storeSlug);
  const next: CheckoutDraft = {
    name: draft.name.trim() || previous?.name || "",
    phone: draft.phone.trim() || previous?.phone || "",
    orderType: draft.orderType || previous?.orderType || "delivery",
    neighborhoodId: draft.neighborhoodId || previous?.neighborhoodId || null,
    street: draft.street || previous?.street || "",
    number: draft.number || previous?.number || "",
    complement: draft.complement ?? previous?.complement ?? "",
  };
  writeRaw(storeSlug, JSON.stringify(next));
}

export function readCheckoutDraft(storeSlug: string): CheckoutDraft | null {
  const raw = readRaw(storeSlug);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as CheckoutDraft;
  } catch {
    return null;
  }
}

export function clearCheckoutDraft(storeSlug: string) {
  if (typeof window === "undefined") return;
  const key = draftKey(storeSlug);
  try {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  } catch {
    /* private mode */
  }
}
