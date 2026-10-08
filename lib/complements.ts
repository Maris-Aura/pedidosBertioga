import type {
  CatalogProduct,
  ComplementGroup,
  ComplementItem,
  OptionItem,
  ProductComplementGroup,
  ProductOption,
} from "@/lib/types";

export function emptyComplementArrays() {
  return {
    complement_groups: [] as ComplementGroup[],
    complement_items: [] as ComplementItem[],
    product_complement_groups: [] as ProductComplementGroup[],
  };
}

/** IDs dos grupos/itens de demonstração — não são cadastro da loja. */
export const DEMO_COMPLEMENT_GROUP_IDS = new Set([
  "opt-acai-size",
  "opt-acai-free",
  "opt-acai-paid",
  "opt-smash-point",
  "opt-smash-extras",
]);

export const DEMO_COMPLEMENT_ITEM_IDS = new Set([
  "oi-500",
  "oi-700",
  "oi-leite",
  "oi-granola",
  "oi-morango",
  "oi-banana",
  "oi-nutella",
  "oi-leite-ninho",
  "oi-medium",
  "oi-well",
  "oi-bacon",
  "oi-egg",
]);

/**
 * Remove itens/grupos de demonstração e duplicatas.
 * Mantém itens cadastrados (UUID) mesmo se estiverem num grupo com id antigo de demo.
 * Mutates arrays in place (não só a referência do objeto wrapper).
 */
export function purgeDemoComplements(source: {
  complement_groups: ComplementGroup[];
  complement_items: ComplementItem[];
  product_complement_groups: ProductComplementGroup[];
  product_options?: ProductOption[];
  option_items?: OptionItem[];
}) {
  let changed = false;

  const nextItems: ComplementItem[] = [];
  const seenItemIds = new Set<string>();
  for (const item of source.complement_items) {
    if (DEMO_COMPLEMENT_ITEM_IDS.has(item.id)) {
      changed = true;
      continue;
    }
    if (seenItemIds.has(item.id)) {
      changed = true;
      continue;
    }
    seenItemIds.add(item.id);
    nextItems.push(item);
  }
  if (nextItems.length !== source.complement_items.length) changed = true;
  source.complement_items.splice(0, source.complement_items.length, ...nextItems);

  const keepGroupIds = new Set(nextItems.map((item) => item.group_id));
  const nextGroups = source.complement_groups.filter((group) => {
    if (!DEMO_COMPLEMENT_GROUP_IDS.has(group.id)) return true;
    return keepGroupIds.has(group.id);
  });
  if (nextGroups.length !== source.complement_groups.length) changed = true;
  source.complement_groups.splice(0, source.complement_groups.length, ...nextGroups);

  const groupIds = new Set(nextGroups.map((item) => item.id));
  const nextLinks = source.product_complement_groups.filter((link) =>
    groupIds.has(link.group_id),
  );
  if (nextLinks.length !== source.product_complement_groups.length) changed = true;
  source.product_complement_groups.splice(
    0,
    source.product_complement_groups.length,
    ...nextLinks,
  );

  if (source.product_options) {
    const nextOptions = source.product_options.filter(
      (item) => !DEMO_COMPLEMENT_GROUP_IDS.has(item.id),
    );
    if (nextOptions.length !== source.product_options.length) changed = true;
    source.product_options.splice(0, source.product_options.length, ...nextOptions);
  }
  if (source.option_items) {
    const nextOptionItems = source.option_items.filter(
      (item) =>
        !DEMO_COMPLEMENT_ITEM_IDS.has(item.id) &&
        !DEMO_COMPLEMENT_GROUP_IDS.has(item.option_id),
    );
    if (nextOptionItems.length !== source.option_items.length) changed = true;
    source.option_items.splice(0, source.option_items.length, ...nextOptionItems);
  }

  return changed;
}

type ComplementsSource = {
  complement_groups?: ComplementGroup[];
  complement_items?: ComplementItem[];
  product_complement_groups?: ProductComplementGroup[];
  product_options?: ProductOption[];
  option_items?: OptionItem[];
};

/** Monta options do produto a partir dos vínculos globais (fallback: legado). */
export function buildProductOptions(
  source: ComplementsSource,
  productId: string,
  storeId: string,
  options?: { includeUnavailable?: boolean },
): (ProductOption & { items: OptionItem[] })[] {
  const includeUnavailable = Boolean(options?.includeUnavailable);
  const links = (source.product_complement_groups ?? []).filter(
    (link) => link.product_id === productId,
  );

  if (links.length > 0 || (source.complement_groups ?? []).length > 0) {
    return links
      .map((link) => {
        const group = (source.complement_groups ?? []).find((item) => item.id === link.group_id);
        if (!group || group.store_id !== storeId) return null;
        const items = (source.complement_items ?? [])
          .filter((item) => item.group_id === group.id)
          .filter((item) => includeUnavailable || item.is_available !== false)
          .map(
            (item): OptionItem => ({
              id: item.id,
              option_id: group.id,
              name: item.name,
              price: item.price,
              description: item.description,
              sold_out: item.is_available === false,
            }),
          );
        // Sem itens disponíveis → não mostra o grupo no cardápio.
        if (!includeUnavailable && items.length === 0) return null;
        const min =
          typeof link.min_quantity === "number" && Number.isFinite(link.min_quantity)
            ? Math.max(0, link.min_quantity)
            : group.min_quantity;
        const maxRaw =
          typeof link.max_quantity === "number" && Number.isFinite(link.max_quantity)
            ? link.max_quantity
            : group.max_quantity;
        const max = Math.max(min, maxRaw);
        return {
          id: group.id,
          store_id: group.store_id,
          product_id: productId,
          title: group.name,
          min_choices: min,
          max_choices: max,
          items,
        };
      })
      .filter((item): item is ProductOption & { items: OptionItem[] } => Boolean(item));
  }

  return (source.product_options ?? [])
    .filter((option) => option.product_id === productId)
    .map((option) => ({
      ...option,
      items: (source.option_items ?? [])
        .filter((item) => item.option_id === option.id)
        .filter((item) => includeUnavailable || !item.sold_out),
    }))
    .filter((option) => includeUnavailable || option.items.length > 0);
}

export function attachCatalogOptions<T extends { id: string; store_id: string }>(
  products: T[],
  source: ComplementsSource,
  options?: { includeUnavailable?: boolean },
): (T & { options: (ProductOption & { items: OptionItem[] })[] })[] {
  return products.map((product) => ({
    ...product,
    options: buildProductOptions(source, product.id, product.store_id, options),
  }));
}

/**
 * Migra product_options legados → grupos globais + vínculos.
 * Não recoloca itens em grupos que já existiam (evita “ressuscitar” exclusões).
 */
export function migrateLegacyOptionsToGlobal(source: {
  product_options: ProductOption[];
  option_items: OptionItem[];
  complement_groups: ComplementGroup[];
  complement_items: ComplementItem[];
  product_complement_groups: ProductComplementGroup[];
}) {
  let changed = false;
  const preexistingGroupIds = new Set(source.complement_groups.map((item) => item.id));
  const groupIds = new Set(preexistingGroupIds);
  const newlyCreatedGroupIds = new Set<string>();
  const linkKeys = new Set(
    source.product_complement_groups.map((item) => `${item.product_id}:${item.group_id}`),
  );
  const itemIds = new Set(source.complement_items.map((item) => item.id));

  for (const option of source.product_options) {
    if (!groupIds.has(option.id)) {
      source.complement_groups.push({
        id: option.id,
        store_id: option.store_id,
        name: option.title,
        min_quantity: option.min_choices,
        max_quantity: Math.max(option.min_choices, option.max_choices),
        is_required: option.min_choices > 0,
        created_at: new Date().toISOString(),
      });
      groupIds.add(option.id);
      newlyCreatedGroupIds.add(option.id);
      changed = true;
    }
    const key = `${option.product_id}:${option.id}`;
    if (!linkKeys.has(key)) {
      source.product_complement_groups.push({
        product_id: option.product_id,
        group_id: option.id,
        min_quantity: option.min_choices,
        max_quantity: Math.max(option.min_choices, option.max_choices),
      });
      linkKeys.add(key);
      changed = true;
    }
  }

  for (const item of source.option_items) {
    if (itemIds.has(item.id)) continue;
    // Ignora itens derivados com id composto
    if (item.id.includes("__") || item.option_id.includes("__")) continue;
    // Grupo já existia: não reimportar itens legados (usuário pode ter apagado).
    if (preexistingGroupIds.has(item.option_id)) continue;
    // Só importa itens de grupos recém-criados nesta migração.
    if (!newlyCreatedGroupIds.has(item.option_id)) continue;
    source.complement_items.push({
      id: item.id,
      group_id: item.option_id,
      name: item.name,
      price: item.price,
      description: item.description ?? "",
      is_available: !item.sold_out,
    });
    itemIds.add(item.id);
    changed = true;
  }

  return changed;
}

export function catalogProductGroupIds(product: CatalogProduct) {
  return product.options.map((option) => option.id);
}
