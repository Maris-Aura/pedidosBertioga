import { applyCoupon, normalizeCouponCode } from "@/lib/coupons";
import { extraDeliveryFees } from "@/lib/store-hours";
import { productIsSoldOut } from "@/lib/product-stock";
import { productSellingPrice } from "@/lib/product-discount";
import {
  buildLoyaltyProfile,
  loyaltyDiscountAmount,
} from "@/lib/loyalty";
import type {
  OrderItem,
  OrderType,
  OrderWithDetails,
  SelectedOption,
  StoreCatalog,
} from "@/lib/types";

export type CheckoutLine = {
  productId: string;
  quantity: number;
  observation?: string;
  options?: { optionTitle: string; name: string }[];
};

export function priceCheckout(input: {
  catalog: StoreCatalog;
  lines: CheckoutLine[];
  orderType: OrderType;
  neighborhoodId: string | null;
  couponCode?: string | null;
  previousOrders: OrderWithDetails[];
  phone: string;
  at?: string | null;
}) {
  const { catalog, orderType } = input;
  const items: Omit<OrderItem, "id" | "order_id">[] = [];
  for (const line of input.lines) {
    const product = catalog.products.find((item) => item.id === line.productId);
    if (!product || productIsSoldOut(product)) {
      return { error: "Um item do carrinho não está mais disponível." };
    }
    const quantity = Math.min(99, Math.max(1, Math.round(line.quantity) || 1));
    const selected: SelectedOption[] = [];
    let extras = 0;
    for (const pick of line.options ?? []) {
      const option = product.options.find((item) => item.title === pick.optionTitle);
      const choice = option?.items.find((item) => item.name === pick.name && !item.sold_out);
      if (!option || !choice) continue;
      selected.push({ optionTitle: option.title, name: choice.name, price: choice.price });
      extras += choice.price;
    }
    items.push({
      product_id: product.id,
      product_name: product.name,
      quantity,
      unit_price: productSellingPrice(product) + extras,
      observation: line.observation?.trim() || null,
      options_selected_json: selected,
    });
  }
  if (items.length === 0) return { error: "Carrinho vazio." };

  const subtotal = items.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
  const neighborhood =
    orderType === "delivery" && input.neighborhoodId
      ? catalog.neighborhoods.find((item) => item.id === input.neighborhoodId) ?? null
      : null;
  if (orderType === "delivery" && !neighborhood) {
    return { error: "Selecione o bairro da entrega." };
  }
  const extras = extraDeliveryFees(
    catalog.store,
    input.at ? new Date(input.at) : new Date(),
  );
  const deliveryFee =
    orderType === "delivery" ? (neighborhood?.delivery_fee ?? 0) + extras.total : 0;
  const coupon = input.couponCode
    ? catalog.coupons.find(
        (item) => item.code === normalizeCouponCode(input.couponCode ?? ""),
      ) ?? null
    : null;
  const isFirst = input.previousOrders.length === 0;
  const couponResult = applyCoupon(coupon, subtotal, isFirst);
  if (couponResult.error) return { error: couponResult.error };
  const loyalty = buildLoyaltyProfile(
    input.previousOrders,
    input.phone,
    catalog.store.loyalty,
  );
  const loyaltyOff = loyaltyDiscountAmount(loyalty.tier, catalog.store.loyalty, subtotal);
  const discount = Math.min(subtotal, couponResult.discount + loyaltyOff);
  const total = Math.round(Math.max(0, subtotal + deliveryFee - discount) * 100) / 100;
  return {
    error: null as string | null,
    items,
    neighborhood,
    subtotal,
    deliveryFee,
    discount,
    total,
    couponCode: coupon?.code ?? null,
  };
}
