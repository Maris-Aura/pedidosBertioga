import { SEED_COURIERS, SEED_PRODUCTS } from "@/lib/mock-data";
import type { StoreSnapshot } from "@/lib/remote-store";
import type { Courier, OrderWithDetails, Product } from "@/lib/types";

function seedProductIds(storeId: string) {
  return new Set(
    SEED_PRODUCTS.filter((item) => item.store_id === storeId).map((item) => item.id),
  );
}

function seedCourierIds(storeId: string) {
  return new Set(
    SEED_COURIERS.filter((item) => item.store_id === storeId).map((item) => item.id),
  );
}

function storeGroupIds(snapshot: StoreSnapshot, storeId: string) {
  return new Set(
    (snapshot.complement_groups ?? [])
      .filter((item) => item.store_id === storeId)
      .map((item) => item.id),
  );
}

/** Pontuação simples: quantos grupos/itens/vínculos a loja tem. */
export function complementRichness(snapshot: StoreSnapshot, storeId: string) {
  const groupIds = storeGroupIds(snapshot, storeId);
  const groups = groupIds.size;
  const items = (snapshot.complement_items ?? []).filter((item) =>
    groupIds.has(item.group_id),
  ).length;
  const links = (snapshot.product_complement_groups ?? []).filter((item) =>
    groupIds.has(item.group_id),
  ).length;
  return groups * 1_000 + items * 10 + links;
}

export function isSeedLikeCatalog(snapshot: StoreSnapshot, storeId: string) {
  const extraProducts = (snapshot.products ?? []).filter(
    (item) => !seedProductIds(storeId).has(item.id),
  );
  const extraCouriers = (snapshot.couriers ?? []).filter(
    (item) => !seedCourierIds(storeId).has(item.id),
  );
  return extraProducts.length === 0 && extraCouriers.length === 0;
}

/** Bloqueia só wipe total (zerar todos os grupos). Edições/exclusões de itens passam. */
export function protectComplements(
  remote: StoreSnapshot,
  incoming: StoreSnapshot,
  storeId: string,
): StoreSnapshot {
  const remoteGroups = (remote.complement_groups ?? []).filter(
    (item) => item.store_id === storeId,
  );
  const incomingGroups = (incoming.complement_groups ?? []).filter(
    (item) => item.store_id === storeId,
  );
  // Snapshot sem nenhum grupo, mas remoto tinha → protege contra apagão acidental.
  if (incomingGroups.length === 0 && remoteGroups.length > 0) {
    return {
      ...incoming,
      complement_groups: remote.complement_groups ?? [],
      complement_items: remote.complement_items ?? [],
      product_complement_groups: remote.product_complement_groups ?? [],
    };
  }
  return incoming;
}

export function protectRicherCatalog(remote: StoreSnapshot, incoming: StoreSnapshot, storeId: string) {
  let next = protectComplements(remote, incoming, storeId);

  if (!isSeedLikeCatalog(incoming, storeId)) return next;

  const remoteExtraProducts = (remote.products ?? []).filter(
    (item) => !seedProductIds(storeId).has(item.id),
  );
  const remoteExtraCouriers = (remote.couriers ?? []).filter(
    (item) => !seedCourierIds(storeId).has(item.id),
  );
  if (remoteExtraProducts.length === 0 && remoteExtraCouriers.length === 0) {
    return next;
  }
  return protectComplements(remote, {
    ...next,
    categories: remote.categories,
    products: remote.products,
    product_options: remote.product_options,
    option_items: remote.option_items,
    neighborhoods: remote.neighborhoods,
    couriers: remote.couriers,
    complement_groups: remote.complement_groups ?? next.complement_groups,
    complement_items: remote.complement_items ?? next.complement_items,
    product_complement_groups:
      remote.product_complement_groups ?? next.product_complement_groups,
  }, storeId);
}

export function restoreCatalogFromOrders(
  snapshot: StoreSnapshot,
  orders: OrderWithDetails[],
  storeId: string,
) {
  const next: StoreSnapshot = {
    ...snapshot,
    products: [...(snapshot.products ?? [])],
    couriers: [...(snapshot.couriers ?? [])],
    categories: [...(snapshot.categories ?? [])],
  };
  const productIds = new Set(next.products.map((item) => item.id));
  const productNames = new Set(next.products.map((item) => item.name.trim().toLowerCase()));
  const courierKeys = new Set(
    next.couriers.map((item) => `${item.id}|${item.phone.replace(/\D/g, "")}`),
  );
  const addedProducts: string[] = [];
  const addedCouriers: string[] = [];
  const fallbackCategory =
    next.categories[0] ?? {
      id: `cat-restaurado-${storeId}`,
      store_id: storeId,
      name: "Cardápio",
      order: 0,
      active: true,
    };
  if (!next.categories[0]) next.categories.push(fallbackCategory);

  for (const order of orders) {
    if (order.store_id !== storeId) continue;
    const courier = order.courier;
    if (courier?.name && courier.phone) {
      const key = `${courier.id}|${courier.phone.replace(/\D/g, "")}`;
      const already = next.couriers.some(
        (item) =>
          item.id === courier.id ||
          item.phone.replace(/\D/g, "") === courier.phone.replace(/\D/g, ""),
      );
      if (!already && !courierKeys.has(key)) {
        const restored: Courier = {
          id: courier.id || `cr-restaurado-${courier.phone.replace(/\D/g, "")}`,
          store_id: storeId,
          name: courier.name,
          phone: courier.phone,
          active: true,
        };
        next.couriers.push(restored);
        courierKeys.add(key);
        addedCouriers.push(restored.name);
      }
    }
    for (const item of order.items ?? []) {
      const name = item.product_name?.trim();
      if (!name) continue;
      const nameKey = name.toLowerCase();
      if (item.product_id && productIds.has(item.product_id)) continue;
      if (productNames.has(nameKey)) continue;
      const restored: Product = {
        id: item.product_id || `prod-restaurado-${crypto.randomUUID()}`,
        store_id: storeId,
        category_id: fallbackCategory.id,
        name,
        description: "Restaurado de um pedido. Confira o preço e a categoria.",
        price: item.unit_price,
        image_url: null,
        active: true,
        sold_out: false,
      };
      next.products.push(restored);
      productIds.add(restored.id);
      productNames.add(nameKey);
      addedProducts.push(restored.name);
    }
  }

  return { snapshot: next, addedProducts, addedCouriers };
}
