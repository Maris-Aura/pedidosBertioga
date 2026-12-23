import { orderIsConfirmed } from "@/lib/order-ready";
import { digitsOnly, formatCurrency } from "@/lib/format";
import type {
  LoyaltyDiscount,
  LoyaltySettings,
  LoyaltyTier,
  OrderWithDetails,
  Store,
} from "@/lib/types";

export const LOYALTY_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export const LOYALTY_TIER_META: {
  id: LoyaltyTier;
  label: string;
  defaultMin: number;
  tone: string;
}[] = [
  { id: "silver", label: "Prata", defaultMin: 10, tone: "bg-slate-200 text-slate-800" },
  { id: "gold", label: "Ouro", defaultMin: 20, tone: "bg-amber-300 text-amber-950" },
  { id: "diamond", label: "Diamante", defaultMin: 35, tone: "bg-sky-200 text-sky-950" },
];

const DEFAULT_MIN: Record<LoyaltyTier, number> = {
  silver: 10,
  gold: 20,
  diamond: 35,
};

export function defaultLoyaltySettings(): LoyaltySettings {
  return {
    enabled: true,
    silver: { type: "percent", value: 0, active: false, min_orders: 10 },
    gold: { type: "percent", value: 0, active: false, min_orders: 20 },
    diamond: { type: "percent", value: 0, active: false, min_orders: 35 },
  };
}

function clampMin(value: number, fallback: number) {
  const next = Math.round(Number(value) || fallback);
  return Math.min(999, Math.max(1, next));
}

export function normalizeLoyaltySettings(settings?: LoyaltySettings | null): LoyaltySettings {
  const base = defaultLoyaltySettings();
  if (!settings) return base;
  base.enabled = settings.enabled !== false;
  for (const tier of ["silver", "gold", "diamond"] as const) {
    const row = settings[tier];
    if (!row) continue;
    base[tier] = {
      type: row.type === "fixed" ? "fixed" : "percent",
      value: Math.max(0, Number(row.value) || 0),
      active: Boolean(row.active),
      min_orders: clampMin(row.min_orders, DEFAULT_MIN[tier]),
    };
  }
  return base;
}

export function loyaltyProgramOn(store?: Pick<Store, "loyalty"> | null) {
  return normalizeLoyaltySettings(store?.loyalty).enabled;
}

export function phoneDigits(phone: string) {
  return digitsOnly(phone);
}

export function ordersByPhone(orders: OrderWithDetails[], phone: string) {
  const digits = phoneDigits(phone);
  if (!digits) return [];
  return orders
    .filter((order) => phoneDigits(order.customer_phone) === digits)
    .filter(orderIsConfirmed)
    .filter((order) => order.status !== "cancelled")
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export function latestCustomerName(orders: OrderWithDetails[], phone: string) {
  const digits = phoneDigits(phone);
  if (!digits) return "";
  const list = orders
    .filter((order) => phoneDigits(order.customer_phone) === digits)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  return list.at(-1)?.customer_name.trim() ?? "";
}

function yearWindow(firstAt: Date, now = new Date()) {
  const elapsed = Math.max(0, now.getTime() - firstAt.getTime());
  const index = Math.floor(elapsed / LOYALTY_YEAR_MS);
  const start = new Date(firstAt.getTime() + index * LOYALTY_YEAR_MS);
  const end = new Date(start.getTime() + LOYALTY_YEAR_MS);
  return { start, end };
}

export function loyaltyTiersByMin(settings: LoyaltySettings) {
  return LOYALTY_TIER_META.map((tier) => ({
    ...tier,
    min: settings[tier.id].min_orders,
  })).sort((a, b) => a.min - b.min);
}

export function loyaltyTierForCount(count: number, settings: LoyaltySettings): LoyaltyTier | null {
  if (!settings.enabled) return null;
  const reached = loyaltyTiersByMin(settings)
    .filter((tier) => count >= tier.min)
    .at(-1);
  return reached?.id ?? null;
}

export function loyaltyTierMeta(tier: LoyaltyTier | null) {
  return LOYALTY_TIER_META.find((item) => item.id === tier) ?? null;
}

export type LoyaltyProfile = {
  phone: string;
  knownName: string;
  totalOrders: number;
  yearOrders: number;
  firstAt: string | null;
  yearStart: string | null;
  yearEnd: string | null;
  tier: LoyaltyTier | null;
  nextTier: LoyaltyTier | null;
  ordersToNext: number;
  enabled: boolean;
};

export function buildLoyaltyProfile(
  orders: OrderWithDetails[],
  phone: string,
  settings?: LoyaltySettings | null,
  now = new Date(),
): LoyaltyProfile {
  const loyalty = normalizeLoyaltySettings(settings);
  const list = ordersByPhone(orders, phone);
  const first = list[0] ? new Date(list[0].created_at) : null;
  const window = first ? yearWindow(first, now) : null;
  const yearOrders = window
    ? list.filter((order) => {
        const time = new Date(order.created_at).getTime();
        return time >= window.start.getTime() && time < window.end.getTime();
      }).length
    : 0;
  const tier = loyaltyTierForCount(yearOrders, loyalty);
  const next = loyaltyTiersByMin(loyalty).find((item) => yearOrders < item.min) ?? null;

  return {
    phone: phoneDigits(phone),
    knownName: list.at(-1)?.customer_name.trim() ?? "",
    totalOrders: list.length,
    yearOrders,
    firstAt: first?.toISOString() ?? null,
    yearStart: window?.start.toISOString() ?? null,
    yearEnd: window?.end.toISOString() ?? null,
    tier,
    nextTier: next?.id ?? null,
    ordersToNext: next ? Math.max(0, next.min - yearOrders) : 0,
    enabled: loyalty.enabled,
  };
}

export function loyaltyDiscountAmount(
  tier: LoyaltyTier | null,
  settings: LoyaltySettings | undefined,
  subtotal: number,
) {
  const loyalty = normalizeLoyaltySettings(settings);
  if (!loyalty.enabled || !tier) return 0;
  const row = loyalty[tier];
  if (!row.active || row.value <= 0) return 0;
  const discount =
    row.type === "percent" ? (subtotal * row.value) / 100 : row.value;
  return Math.round(Math.min(subtotal, discount) * 100) / 100;
}

export function loyaltyDiscountLabel(discount: LoyaltyDiscount) {
  if (!discount.active || discount.value <= 0) return "Nenhum desconto lançado ainda";
  if (discount.type === "percent") return `${discount.value}% de desconto`;
  return `${formatCurrency(discount.value)} de desconto`;
}

export function storeLoyaltySettings(store: Pick<Store, "loyalty">) {
  return normalizeLoyaltySettings(store.loyalty);
}
