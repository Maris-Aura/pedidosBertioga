import type { Product } from "@/lib/types";

export type ProductDiscountFields = Pick<
  Product,
  "price" | "discount_percent" | "discount_amount"
>;

function money(value: number) {
  return Math.round(Math.max(0, value) * 100) / 100;
}

export function normalizeProductDiscount<T extends ProductDiscountFields>(product: T): T {
  const percent = Math.min(100, Math.max(0, Number(product.discount_percent) || 0));
  const amount = Math.max(0, Number(product.discount_amount) || 0);
  return {
    ...product,
    discount_percent: percent,
    discount_amount: amount,
  };
}

export function productListPrice(product: ProductDiscountFields) {
  return money(Number(product.price) || 0);
}

/** Desconto só no item principal (complementos ficam no valor cheio). */
export function productDiscountOff(product: ProductDiscountFields) {
  const list = productListPrice(product);
  const percent = Math.min(100, Math.max(0, Number(product.discount_percent) || 0));
  const amount = Math.max(0, Number(product.discount_amount) || 0);
  const afterPercent = list * (1 - percent / 100);
  return money(Math.min(list, list - afterPercent + amount));
}

export function productSellingPrice(product: ProductDiscountFields) {
  return money(productListPrice(product) - productDiscountOff(product));
}

export function productHasDiscount(product: ProductDiscountFields) {
  return productDiscountOff(product) > 0;
}

/** Percentual efetivo para selo do cliente, ex.: -15% */
export function productDiscountPercentLabel(product: ProductDiscountFields) {
  const list = productListPrice(product);
  const off = productDiscountOff(product);
  if (list <= 0 || off <= 0) return null;
  const rounded = Math.round((off / list) * 100);
  return `-${Math.min(100, Math.max(1, rounded))}%`;
}
