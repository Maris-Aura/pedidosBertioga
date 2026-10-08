import type { StoreSnapshot } from "@/lib/remote-store";
import { productIsSoldOut } from "@/lib/product-stock";
import { attachCatalogOptions, migrateLegacyOptionsToGlobal, purgeDemoComplements } from "@/lib/complements";
import type { StoreCatalog } from "@/lib/types";

export function catalogFromSnapshot(
  snapshot: StoreSnapshot,
  options?: {
    includeSoldOut?: boolean;
    includeInactive?: boolean;
    includeUnavailableOptions?: boolean;
  },
): StoreCatalog | null {
  const store = snapshot.stores[0];
  if (!store?.active) return null;

  const source = {
    complement_groups: [...(snapshot.complement_groups ?? [])],
    complement_items: [...(snapshot.complement_items ?? [])],
    product_complement_groups: [...(snapshot.product_complement_groups ?? [])],
    product_options: [...(snapshot.product_options ?? [])],
    option_items: [...(snapshot.option_items ?? [])],
  };
  migrateLegacyOptionsToGlobal(source);
  purgeDemoComplements(source);

  const products = attachCatalogOptions(
    snapshot.products.filter(
      (item) =>
        item.store_id === store.id &&
        (options?.includeInactive || item.active) &&
        (options?.includeSoldOut || !productIsSoldOut(item)),
    ),
    source,
    {
      includeUnavailable: Boolean(
        options?.includeUnavailableOptions ?? options?.includeInactive,
      ),
    },
  );

  return {
    store,
    categories: snapshot.categories
      .filter((item) => item.store_id === store.id && item.active)
      .sort((a, b) => a.order - b.order),
    products,
    neighborhoods: snapshot.neighborhoods.filter((item) => item.store_id === store.id),
    couriers: snapshot.couriers.filter(
      (item) =>
        item.store_id === store.id &&
        (options?.includeInactive || item.active),
    ),
    coupons: (snapshot.coupons ?? []).filter((item) => item.store_id === store.id && item.active),
  };
}
