import type {
  Category,
  ComplementGroup,
  ComplementItem,
  DaySchedule,
  OptionItem,
  Product,
  ProductComplementGroup,
  ProductOption,
  Store,
  WeekdayId,
  WeeklyHours,
} from "@/lib/types";
import type { StoreSnapshot } from "@/lib/remote-store";

const UUID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

const WEEKDAY_MAP: Record<string, WeekdayId> = {
  SUNDAY: "sun",
  MONDAY: "mon",
  TUESDAY: "tue",
  WEDNESDAY: "wed",
  THURSDAY: "thu",
  FRIDAY: "fri",
  SATURDAY: "sat",
};

const LOGO_BASE = "https://static-images.ifood.com.br/image/upload/t_high/logosgde/";
const DISH_BASE = "https://static-images.ifood.com.br/image/upload/t_medium/pratos/";

export type IfoodParsedMenu = {
  merchantId: string;
  merchantName?: string;
  description?: string;
  logoUrl?: string;
  coverUrl?: string;
  phone?: string;
  weeklyHours?: WeeklyHours;
  categories: {
    name: string;
    items: {
      name: string;
      description: string;
      price: number;
      imageUrl: string | null;
      active: boolean;
      soldOut: boolean;
      options: {
        title: string;
        min: number;
        max: number;
        items: { name: string; price: number; soldOut?: boolean }[];
      }[];
    }[];
  }[];
};

export type IfoodImportResult = {
  snapshot: StoreSnapshot;
  stats: {
    categories: number;
    products: number;
    options: number;
    optionItems: number;
    merchantId: string;
    merchantName?: string;
    source: "url" | "json";
  };
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function money(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return Number(value.toFixed(2));
  if (typeof value === "string") {
    const parsed = Number(value.replace(",", "."));
    return Number.isFinite(parsed) ? Number(parsed.toFixed(2)) : 0;
  }
  const nested = asRecord(value);
  if (nested) {
    if (nested.value != null) return money(nested.value);
    if (nested.min != null) return money(nested.min);
    if (nested.unitPrice != null) return money(nested.unitPrice);
  }
  return 0;
}

function text(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return fallback;
}

function minutesToHhMm(total: number) {
  const normalized = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function parseStart(start: string) {
  const [hours, minutes] = start.split(":").map((part) => Number(part) || 0);
  return hours * 60 + minutes;
}

export function extractIfoodMerchantId(urlOrId: string): string | null {
  const raw = urlOrId.trim();
  if (!raw) return null;
  if (UUID_RE.test(raw) && raw.length === 36) return raw.toLowerCase();
  const match = raw.match(UUID_RE);
  return match ? match[0].toLowerCase() : null;
}

function imageFromResource(fileName: string | undefined, kind: "logo" | "dish") {
  if (!fileName) return null;
  if (/^https?:\/\//i.test(fileName)) return fileName;
  return `${kind === "logo" ? LOGO_BASE : DISH_BASE}${fileName.replace(/^\//, "")}`;
}

function itemImage(item: Record<string, unknown>): string | null {
  const direct =
    text(item.logoUrl) ||
    text(item.imageUrl) ||
    text(item.image) ||
    text(asRecord(item.image)?.url);
  if (direct) return /^https?:\/\//i.test(direct) ? direct : imageFromResource(direct, "dish");
  for (const resource of asArray(item.resources)) {
    const row = asRecord(resource);
    if (!row) continue;
    const type = text(row.type).toUpperCase();
    if (type && type !== "LOGO" && type !== "IMAGE" && type !== "PRODUCT") continue;
    const fileName = text(row.fileName) || text(row.url);
    const url = imageFromResource(fileName, "dish");
    if (url) return url;
  }
  return null;
}

function optionGroupsFromItem(item: Record<string, unknown>) {
  const groups: IfoodParsedMenu["categories"][number]["items"][number]["options"] = [];
  const rawGroups = [
    ...asArray(item.choices),
    ...asArray(item.optionGroups),
    ...asArray(item.garnishGroups),
    ...asArray(asRecord(item.product)?.optionGroups),
  ];

  for (const group of rawGroups) {
    const row = asRecord(group);
    if (!row) continue;
    const title =
      text(row.name) || text(row.title) || text(row.description) || "Complementos";
    const min = Number(row.min ?? row.min_choices ?? row.minPermitted ?? 0) || 0;
    const max =
      Number(row.max ?? row.max_choices ?? row.maxPermitted ?? row.maxQuantity ?? 1) || 1;
    const optionItems = [
      ...asArray(row.garnishItens),
      ...asArray(row.garnishItems),
      ...asArray(row.options),
      ...asArray(row.itens),
      ...asArray(row.items),
    ]
      .map((entry) => {
        const option = asRecord(entry);
        if (!option) return null;
        const name =
          text(option.description) ||
          text(option.name) ||
          text(asRecord(option.product)?.name);
        if (!name) return null;
        const status = text(option.status || option.availability).toUpperCase();
        return {
          name,
          price: money(
            option.unitPrice ??
              option.price ??
              option.addition ??
              asRecord(option.price)?.value,
          ),
          soldOut: status === "UNAVAILABLE" || Boolean(option.soldOut),
        };
      })
      .filter(Boolean) as { name: string; price: number; soldOut?: boolean }[];

    if (optionItems.length === 0) continue;
    groups.push({ title, min, max: Math.max(max, min || 1), items: optionItems });
  }
  return groups;
}

function productsFromCategory(category: Record<string, unknown>) {
  const rawItems = [
    ...asArray(category.itens),
    ...asArray(category.items),
    ...asArray(category.products),
  ];
  const products: IfoodParsedMenu["categories"][number]["items"] = [];

  for (const entry of rawItems) {
    const item = asRecord(entry);
    if (!item) continue;
    const product = asRecord(item.product) || item;
    const name =
      text(item.description) ||
      text(item.name) ||
      text(product.name) ||
      text(product.description);
    if (!name) continue;
    const status = text(item.status || item.availability || product.status).toUpperCase();
    const price = money(
      item.unitMinPrice ??
        item.unitPrice ??
        item.price ??
        asRecord(item.price)?.value ??
        product.price,
    );
    const details = text(item.details);
    products.push({
      name,
      description: details || text(product.description) || "",
      price,
      imageUrl: itemImage(item) || itemImage(product),
      active: status !== "UNAVAILABLE",
      soldOut: status === "UNAVAILABLE" || Boolean(item.soldOut),
      options: optionGroupsFromItem(item),
    });
  }
  return products;
}

function categoriesFromPayload(payload: unknown): IfoodParsedMenu["categories"] {
  const root = asRecord(payload) || {};
  const candidates = [
    asArray(payload),
    asArray(root.menu),
    asArray(root.categories),
    asArray(root.data),
    asArray(asRecord(root.data)?.menu),
    asArray(asRecord(root.data)?.categories),
    asArray(asRecord(root.catalog)?.categories),
    asArray(asRecord(root.result)?.menu),
  ];

  for (const list of candidates) {
    if (list.length === 0) continue;
    const mapped = list
      .map((entry) => {
        const category = asRecord(entry);
        if (!category) return null;
        const name = text(category.name) || text(category.description) || text(category.code);
        if (!name) return null;
        const items = productsFromCategory(category);
        if (items.length === 0 && !asArray(category.itens).length && !asArray(category.items).length) {
          // Category-like object without items — skip empty shells
          if (!("itens" in category || "items" in category || "products" in category)) return null;
        }
        return { name, items };
      })
      .filter(Boolean) as IfoodParsedMenu["categories"];
    if (mapped.some((category) => category.items.length > 0) || mapped.length > 0) {
      return mapped.filter((category) => category.items.length > 0 || category.name);
    }
  }
  return [];
}

function weeklyHoursFromShifts(shifts: unknown[]): WeeklyHours | undefined {
  if (shifts.length === 0) return undefined;
  const base: WeeklyHours = {
    sun: { closed: true, open: "18:00", close: "23:58" },
    mon: { closed: true, open: "18:00", close: "23:58" },
    tue: { closed: true, open: "18:00", close: "23:58" },
    wed: { closed: true, open: "18:00", close: "23:58" },
    thu: { closed: true, open: "18:00", close: "23:58" },
    fri: { closed: true, open: "18:00", close: "23:58" },
    sat: { closed: true, open: "18:00", close: "23:58" },
  };
  for (const entry of shifts) {
    const shift = asRecord(entry);
    if (!shift) continue;
    const day = WEEKDAY_MAP[text(shift.dayOfWeek).toUpperCase()];
    if (!day) continue;
    const start = text(shift.start, "18:00:00").slice(0, 5);
    const duration = Number(shift.duration) || 0;
    const close = duration > 0 ? minutesToHhMm(parseStart(start) + duration) : "23:58";
    const schedule: DaySchedule = { closed: false, open: start, close };
    base[day] = schedule;
  }
  return base;
}

export function parseIfoodMenuPayload(
  payload: unknown,
  merchantId: string,
  merchantExtra?: Record<string, unknown> | null,
): IfoodParsedMenu {
  const categories = categoriesFromPayload(payload);
  const extra = merchantExtra || asRecord(payload) || {};
  const resources = asArray(extra.resources);
  let logoUrl: string | undefined;
  let coverUrl: string | undefined;
  for (const resource of resources) {
    const row = asRecord(resource);
    if (!row) continue;
    const type = text(row.type).toUpperCase();
    const fileName = text(row.fileName);
    if (type === "LOGO") logoUrl = imageFromResource(fileName, "logo") || undefined;
    if (type === "HEADER" || type === "COVER") {
      coverUrl = imageFromResource(fileName, "logo") || undefined;
    }
  }
  return {
    merchantId,
    merchantName: text(extra.name) || undefined,
    description: text(extra.description) || undefined,
    logoUrl,
    coverUrl,
    phone: text(extra.phoneIf) || text(extra.phone) || undefined,
    weeklyHours: weeklyHoursFromShifts(asArray(extra.shifts)),
    categories,
  };
}

async function ifoodFetch(url: string) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      Origin: "https://www.ifood.com.br",
      Referer: "https://www.ifood.com.br/",
      "Accept-Language": "pt-BR,pt;q=0.9",
    },
    cache: "no-store",
  });
  const textBody = await response.text();
  let json: unknown = null;
  try {
    json = JSON.parse(textBody);
  } catch {
    json = null;
  }
  return { ok: response.ok, status: response.status, json, text: textBody };
}

export async function fetchIfoodCatalogByUrl(urlOrId: string): Promise<{
  parsed?: IfoodParsedMenu;
  error?: string;
  merchantId?: string;
  blocked?: boolean;
}> {
  const merchantId = extractIfoodMerchantId(urlOrId);
  if (!merchantId) {
    return { error: "Não achei o código da loja no link do iFood." };
  }

  const extraRes = await ifoodFetch(
    `https://marketplace.ifood.com.br/v1/merchants/${merchantId}/extra?latitude=-23.820441&longitude=-46.124652`,
  );
  const extra = asRecord(extraRes.json);
  const lat = Number(asRecord(extra?.address)?.latitude) || -23.820441;
  const lng = Number(asRecord(extra?.address)?.longitude) || -46.124652;

  const menuUrls = [
    `https://marketplace.ifood.com.br/v1/merchants/${merchantId}/menu?latitude=${lat}&longitude=${lng}&channel=IFOOD`,
    `https://marketplace.ifood.com.br/v1/merchants/${merchantId}/menu?latitude=${lat}&longitude=${lng}&channel=IFOOD&category=`,
  ];

  for (const menuUrl of menuUrls) {
    const menuRes = await ifoodFetch(menuUrl);
    if (!menuRes.ok || !menuRes.json) {
      if (menuRes.status === 403 || /cloudflare|blocked|enable cookies/i.test(menuRes.text)) {
        continue;
      }
      continue;
    }
    const parsed = parseIfoodMenuPayload(menuRes.json, merchantId, extra);
    if (parsed.categories.some((category) => category.items.length > 0)) {
      return { parsed, merchantId };
    }
  }

  return {
    merchantId,
    blocked: true,
    error:
      "O iFood bloqueou a leitura automática do cardápio. Cole o JSON do menu (aba Network no Chrome) ou envie o arquivo.",
    parsed: extra
      ? parseIfoodMenuPayload({ menu: [] }, merchantId, extra)
      : undefined,
  };
}

function newId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function applyIfoodMenuToSnapshot(
  snapshot: StoreSnapshot,
  parsed: IfoodParsedMenu,
  options?: { replaceMenu?: boolean; updateStoreMeta?: boolean },
): IfoodImportResult {
  const store = snapshot.stores[0];
  if (!store) throw new Error("Snapshot sem loja.");

  const replaceMenu = options?.replaceMenu !== false;
  const updateStoreMeta = options?.updateStoreMeta !== false;

  const nextStore: Store = { ...store };
  if (updateStoreMeta) {
    if (parsed.merchantName) nextStore.name = parsed.merchantName;
    if (parsed.logoUrl) nextStore.logo_url = parsed.logoUrl;
    if (parsed.coverUrl) nextStore.cover_url = parsed.coverUrl;
    if (parsed.phone) nextStore.whatsapp = parsed.phone.replace(/\D/g, "");
    if (parsed.weeklyHours) nextStore.weekly_hours = parsed.weeklyHours;
  }

  const categories: Category[] = [];
  const products: Product[] = [];
  const product_options: ProductOption[] = [];
  const option_items: OptionItem[] = [];
  const complement_groups: ComplementGroup[] = [];
  const complement_items: ComplementItem[] = [];
  const product_complement_groups: ProductComplementGroup[] = [];
  const now = new Date().toISOString();

  parsed.categories.forEach((category, categoryIndex) => {
    const categoryId = newId("cat");
    categories.push({
      id: categoryId,
      store_id: store.id,
      name: category.name,
      order: categoryIndex + 1,
      active: true,
    });
    for (const item of category.items) {
      const productId = newId("prod");
      products.push({
        id: productId,
        store_id: store.id,
        category_id: categoryId,
        name: item.name,
        description: item.description,
        price: item.price,
        image_url: item.imageUrl,
        active: item.active,
        sold_out: item.soldOut,
      });
      for (const group of item.options) {
        const optionId = newId("opt");
        product_options.push({
          id: optionId,
          store_id: store.id,
          product_id: productId,
          title: group.title,
          min_choices: group.min,
          max_choices: group.max,
        });
        complement_groups.push({
          id: optionId,
          store_id: store.id,
          name: group.title,
          min_quantity: group.min,
          max_quantity: group.max,
          is_required: group.min > 0,
          created_at: now,
        });
        product_complement_groups.push({
          product_id: productId,
          group_id: optionId,
        });
        for (const optionItem of group.items) {
          const itemId = newId("oi");
          option_items.push({
            id: itemId,
            option_id: optionId,
            name: optionItem.name,
            price: optionItem.price,
            sold_out: optionItem.soldOut,
          });
          complement_items.push({
            id: itemId,
            group_id: optionId,
            name: optionItem.name,
            price: optionItem.price,
            description: "",
            is_available: !optionItem.soldOut,
          });
        }
      }
    }
  });

  const next: StoreSnapshot = {
    ...snapshot,
    stores: [nextStore],
    categories: replaceMenu
      ? categories
      : [...snapshot.categories.filter((item) => item.store_id !== store.id), ...categories],
    products: replaceMenu
      ? products
      : [...snapshot.products.filter((item) => item.store_id !== store.id), ...products],
    product_options: replaceMenu
      ? product_options
      : [
          ...snapshot.product_options.filter((item) => item.store_id !== store.id),
          ...product_options,
        ],
    option_items: replaceMenu
      ? option_items
      : [
          ...snapshot.option_items.filter(
            (item) =>
              !snapshot.product_options.some(
                (option) =>
                  option.id === item.option_id && option.store_id === store.id,
              ),
          ),
          ...option_items,
        ],
    complement_groups: replaceMenu
      ? complement_groups
      : [
          ...(snapshot.complement_groups ?? []).filter((item) => item.store_id !== store.id),
          ...complement_groups,
        ],
    complement_items: replaceMenu
      ? complement_items
      : [
          ...(snapshot.complement_items ?? []).filter(
            (item) =>
              !(snapshot.complement_groups ?? []).some(
                (group) => group.id === item.group_id && group.store_id === store.id,
              ),
          ),
          ...complement_items,
        ],
    product_complement_groups: replaceMenu
      ? product_complement_groups
      : [
          ...(snapshot.product_complement_groups ?? []).filter(
            (item) =>
              !(snapshot.complement_groups ?? []).some(
                (group) => group.id === item.group_id && group.store_id === store.id,
              ),
          ),
          ...product_complement_groups,
        ],
  };

  return {
    snapshot: next,
    stats: {
      categories: categories.length,
      products: products.length,
      options: product_options.length,
      optionItems: option_items.length,
      merchantId: parsed.merchantId,
      merchantName: parsed.merchantName || nextStore.name,
      source: "json",
    },
  };
}
