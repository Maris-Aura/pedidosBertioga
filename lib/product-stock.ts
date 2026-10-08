import type { Product } from "@/lib/types";

export function productIsSoldOut(
  product: Pick<Product, "sold_out" | "track_stock" | "stock_qty">,
) {
  if (product.sold_out) return true;
  if (product.track_stock) return (product.stock_qty ?? 0) <= 0;
  return false;
}

export function normalizeProductStock<T extends Product>(product: T): T {
  const track = Boolean(product.track_stock);
  const qty = track ? Math.max(0, Math.round(Number(product.stock_qty) || 0)) : null;
  return {
    ...product,
    track_stock: track,
    stock_qty: qty,
    sold_out: track ? qty === 0 : Boolean(product.sold_out),
  };
}
