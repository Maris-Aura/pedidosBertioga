import {
  SEED_CATEGORIES,
  SEED_COMPLEMENT_GROUPS,
  SEED_COMPLEMENT_ITEMS,
  SEED_COURIERS,
  SEED_NEIGHBORHOODS,
  SEED_OPTION_ITEMS,
  SEED_OPTIONS,
  SEED_PRODUCT_COMPLEMENT_GROUPS,
  SEED_PRODUCTS,
  SEED_STORES,
  SEED_USERS,
} from "./mock-data";
import { productIsSoldOut, normalizeProductStock } from "./product-stock";
import { normalizeProductDiscount, productSellingPrice } from "@/lib/product-discount";
import { defaultLoyaltySettings, normalizeLoyaltySettings } from "@/lib/loyalty";
import { isSeedLikeCatalog, protectComplements, protectRicherCatalog, complementRichness } from "@/lib/recover-catalog";
import { defaultWeeklyHours, storeIsReceivingOrders } from "@/lib/store-hours";
import { syncPrinterSettingsPatch } from "@/lib/store-printer";
import {
  attachCatalogOptions,
  migrateLegacyOptionsToGlobal,
  purgeDemoComplements,
} from "@/lib/complements";
import type { StoreSnapshot } from "@/lib/remote-store";
import { preferMediaUrl } from "@/lib/store-media";
import type {
  Category,
  CheckoutPayload,
  ComplementGroup,
  ComplementItem,
  Coupon,
  Courier,
  Neighborhood,
  OptionItem,
  Order,
  OrderItem,
  OrderStatus,
  OrderWithDetails,
  Product,
  ProductComplementGroup,
  ProductOption,
  Store,
  StoreCatalog,
  StoreReview,
  StoreUser,
} from "./types";

const DB_KEY = "pedidos-bertioga-db";
const SESSION_KEY = "pedidos-bertioga-session";
const PENDING_PAY_KEY = "pb-pending-pay-orders";
const CHANNEL = "pedidos-bertioga";

function isOnlineUnpaid(order: Pick<Order, "payment_method" | "payment_status">) {
  const online =
    order.payment_method === "pix" ||
    order.payment_method === "card_online" ||
    order.payment_method === "picpay";
  return online && order.payment_status !== "paid";
}

function readPendingPayOrders(): OrderWithDetails[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(PENDING_PAY_KEY);
    return raw ? (JSON.parse(raw) as OrderWithDetails[]) : [];
  } catch {
    return [];
  }
}

function writePendingPayOrders(orders: OrderWithDetails[]) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(PENDING_PAY_KEY, JSON.stringify(orders));
}

function upsertPendingPayOrder(order: OrderWithDetails) {
  const list = readPendingPayOrders().filter((item) => item.id !== order.id);
  list.unshift(order);
  writePendingPayOrders(list);
}

function removePendingPayOrder(orderId: string) {
  writePendingPayOrders(readPendingPayOrders().filter((item) => item.id !== orderId));
}

export type DemoDB = {
  stores: Store[];
  users: StoreUser[];
  categories: Category[];
  products: Product[];
  product_options: ProductOption[];
  option_items: OptionItem[];
  complement_groups: ComplementGroup[];
  complement_items: ComplementItem[];
  product_complement_groups: ProductComplementGroup[];
  neighborhoods: Neighborhood[];
  couriers: Courier[];
  orders: Order[];
  order_items: OrderItem[];
  coupons: Coupon[];
  reviews: StoreReview[];
};

function seed(): DemoDB {
  return {
    stores: structuredClone(SEED_STORES),
    users: structuredClone(SEED_USERS),
    categories: structuredClone(SEED_CATEGORIES),
    products: structuredClone(SEED_PRODUCTS),
    product_options: structuredClone(SEED_OPTIONS),
    option_items: structuredClone(SEED_OPTION_ITEMS),
    complement_groups: structuredClone(SEED_COMPLEMENT_GROUPS),
    complement_items: structuredClone(SEED_COMPLEMENT_ITEMS),
    product_complement_groups: structuredClone(SEED_PRODUCT_COMPLEMENT_GROUPS),
    neighborhoods: structuredClone(SEED_NEIGHBORHOODS),
    couriers: structuredClone(SEED_COURIERS),
    orders: [],
    order_items: [],
    coupons: [],
    reviews: [],
  };
}

const STORE_DEFAULTS: Record<
  string,
  Pick<Store, "name" | "logo_url" | "hours">
> = {
  "store-acai": {
    name: "Fast Cuscuz e Açaí",
    logo_url: "/stores/acai.png",
    hours: "11:00–22:00",
  },
  "store-burger": {
    name: "Carioca Burguers",
    logo_url: "/stores/burguer.svg",
    hours: "18:00–23:30",
  },
};

const PRODUCT_IMAGES: Record<string, string> = {
  "prod-acai-500":
    "https://images.unsplash.com/photo-1505252585461-04db1eb84625?auto=format&fit=crop&w=640&q=80",
  "prod-cuscuz":
    "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=640&q=80",
  "prod-smash":
    "https://images.unsplash.com/photo-1568901345627-8ff6654a8cdc?auto=format&fit=crop&w=640&q=80",
  "prod-fries":
    "https://images.unsplash.com/photo-1573080496120-ff74b206e2a4?auto=format&fit=crop&w=640&q=80",
};

function migrateDb(db: DemoDB) {
  let changed = false;

  if (!Array.isArray(db.stores) || db.stores.length === 0) {
    db.stores = structuredClone(SEED_STORES);
    changed = true;
  } else {
    for (const seedStore of SEED_STORES) {
      const exists = db.stores.some(
        (store) =>
          store.id === seedStore.id ||
          resolveStoreSlug(store.slug) === resolveStoreSlug(seedStore.slug),
      );
      if (!exists) {
        db.stores.push(structuredClone(seedStore));
        changed = true;
      }
    }
  }
  if (!Array.isArray(db.users)) {
    db.users = structuredClone(SEED_USERS);
    changed = true;
  }
  if (!Array.isArray(db.categories)) {
    db.categories = [];
    changed = true;
  }
  if (!Array.isArray(db.products)) {
    db.products = [];
    changed = true;
  }
  if (!Array.isArray(db.product_options)) {
    db.product_options = [];
    changed = true;
  }
  if (!Array.isArray(db.option_items)) {
    db.option_items = [];
    changed = true;
  }
  if (!Array.isArray(db.neighborhoods)) {
    db.neighborhoods = [];
    changed = true;
  }
  for (const neighborhood of db.neighborhoods) {
    if (
      typeof neighborhood.delivery_minutes !== "number" ||
      !Number.isFinite(neighborhood.delivery_minutes)
    ) {
      neighborhood.delivery_minutes = 20;
      changed = true;
    }
  }
  if (!Array.isArray(db.couriers)) {
    db.couriers = [];
    changed = true;
  }
  if (!Array.isArray(db.orders)) {
    db.orders = [];
    changed = true;
  }
  if (!Array.isArray(db.order_items)) {
    db.order_items = [];
    changed = true;
  }

  for (const store of db.stores) {
    const defaults = STORE_DEFAULTS[store.id];
    if (defaults) {
      if (!store.logo_url) {
        store.logo_url = defaults.logo_url;
        changed = true;
      }
      if (!store.hours) {
        store.hours = defaults.hours;
        changed = true;
      }
    }
    if (store.slug === "burger") {
      store.slug = "burguer";
      changed = true;
    }
    if (store.logo_url === "/stores/acai.svg") {
      store.logo_url = "/stores/acai.png";
      changed = true;
    }
    if (store.logo_url === "/stores/burger.svg") {
      store.logo_url = "/stores/burguer.svg";
      changed = true;
    }
    if (!store.weekly_hours) {
      store.weekly_hours = defaultWeeklyHours(store.hours);
      changed = true;
    }
    if (store.kitchen_beeps !== 1 && store.kitchen_beeps !== 2 && store.kitchen_beeps !== 3) {
      store.kitchen_beeps = 3;
      changed = true;
    }
    if (
      typeof store.kitchen_volume !== "number" ||
      store.kitchen_volume < 1 ||
      store.kitchen_volume > 10
    ) {
      store.kitchen_volume = 10;
      changed = true;
    }
    if (typeof store.kitchen_background_sound !== "boolean") {
      store.kitchen_background_sound = true;
      changed = true;
    }
    if (store.menu_layout !== "list" && store.menu_layout !== "grid") {
      store.menu_layout = "list";
      changed = true;
    }
    if (typeof store.accepting_orders !== "boolean") {
      store.accepting_orders = true;
      changed = true;
    }
    if (!store.hours) {
      store.hours = "11:00–22:00";
      changed = true;
    }
    if (store.whatsapp === undefined) {
      store.whatsapp = "";
      changed = true;
    }
    if (store.picpay_user === undefined) {
      store.picpay_user = "";
      changed = true;
    }
    if (typeof store.picpay_api !== "boolean") {
      store.picpay_api = false;
      changed = true;
    }
    if (typeof store.extra_sunday_fee !== "number") {
      store.extra_sunday_fee = 0;
      changed = true;
    }
    if (typeof store.extra_night_fee !== "number") {
      store.extra_night_fee = 0;
      changed = true;
    }
    if (!store.night_starts_at) {
      store.night_starts_at = "22:00";
      changed = true;
    }
    if (typeof store.paused_high_demand !== "boolean") {
      store.paused_high_demand = false;
      changed = true;
    }
    if (typeof store.auto_accept_orders !== "boolean") {
      store.auto_accept_orders = false;
      changed = true;
    }
    if (typeof store.auto_print_orders !== "boolean") {
      if (typeof store.auto_print_on_accept === "boolean") {
        store.auto_print_orders = store.auto_print_on_accept;
      } else {
        store.auto_print_orders = false;
      }
      changed = true;
    }
    if (store.auto_print_on_accept !== store.auto_print_orders) {
      store.auto_print_on_accept = store.auto_print_orders;
      changed = true;
    }
    if (store.cnpj === undefined) {
      store.cnpj = "";
      changed = true;
    }
    if (typeof store.prep_minutes !== "number" || store.prep_minutes === 45) {
      // Padrão antigo era 45; loja usa 25 min de preparo.
      store.prep_minutes = 25;
      changed = true;
    }
    if (store.cover_url === undefined) {
      store.cover_url = "";
      changed = true;
    }
    if (typeof store.cover_position !== "number") {
      store.cover_position = 50;
      changed = true;
    }
    if (!store.kitchen_sound) {
      store.kitchen_sound = "sirene";
      changed = true;
    }
    {
      const width =
        store.printer_paper_width === "58mm" || store.printer_paper_width === "80mm"
          ? store.printer_paper_width
          : store.print_width === "58mm" || store.print_width === "80mm"
            ? store.print_width
            : "80mm";
      if (store.printer_paper_width !== width || store.print_width !== width) {
        store.printer_paper_width = width;
        store.print_width = width;
        changed = true;
      }
    }
    {
      const copiesRaw = store.printer_copies ?? store.print_copies ?? 1;
      const copies = Math.min(3, Math.max(1, Number(copiesRaw) || 1));
      if (store.printer_copies !== copies || store.print_copies !== copies) {
        store.printer_copies = copies;
        store.print_copies = copies;
        changed = true;
      }
    }
    if (typeof store.print_delay_ms !== "number") {
      store.print_delay_ms = 400;
      changed = true;
    }
    if (typeof store.kitchen_night !== "boolean") {
      store.kitchen_night = false;
      changed = true;
    }
    if (typeof store.kitchen_large_font !== "boolean") {
      store.kitchen_large_font = false;
      changed = true;
    }
    if (typeof store.kitchen_tv !== "boolean") {
      store.kitchen_tv = false;
      changed = true;
    }
    if (!store.loyalty) {
      store.loyalty = defaultLoyaltySettings();
      changed = true;
    } else {
      store.loyalty = normalizeLoyaltySettings(store.loyalty);
    }
    if (typeof store.force_open !== "boolean") {
      store.force_open = false;
      changed = true;
    }
  }

  if (!db.coupons) {
    db.coupons = [];
    changed = true;
  }

  if (!db.reviews) {
    db.reviews = [];
    changed = true;
  }

  if (!db.complement_groups) {
    db.complement_groups = [];
    changed = true;
  }
  if (!db.complement_items) {
    db.complement_items = [];
    changed = true;
  }
  if (!db.product_complement_groups) {
    db.product_complement_groups = [];
    changed = true;
  }
  if (
    migrateLegacyOptionsToGlobal({
      product_options: db.product_options ?? [],
      option_items: db.option_items ?? [],
      complement_groups: db.complement_groups,
      complement_items: db.complement_items,
      product_complement_groups: db.product_complement_groups,
    })
  ) {
    changed = true;
  }
  if (
    purgeDemoComplements({
      complement_groups: db.complement_groups,
      complement_items: db.complement_items,
      product_complement_groups: db.product_complement_groups,
      product_options: db.product_options,
      option_items: db.option_items,
    })
  ) {
    changed = true;
  }
  // Não restaura seed automaticamente — isso recriava grupos/itens apagados.

  for (const product of db.products) {
    const image = PRODUCT_IMAGES[product.id];
    if (image && !product.image_url) {
      product.image_url = image;
      changed = true;
    }
    if (typeof product.sold_out !== "boolean") {
      product.sold_out = false;
      changed = true;
    }
    if (typeof product.track_stock !== "boolean") {
      product.track_stock = false;
      changed = true;
    }
    if (product.stock_qty === undefined) {
      product.stock_qty = null;
      changed = true;
    }
    const nextDiscount = normalizeProductDiscount(product);
    if (
      product.discount_percent !== nextDiscount.discount_percent ||
      product.discount_amount !== nextDiscount.discount_amount
    ) {
      product.discount_percent = nextDiscount.discount_percent;
      product.discount_amount = nextDiscount.discount_amount;
      changed = true;
    }
  }

  for (const item of db.option_items) {
    if (typeof item.sold_out !== "boolean") {
      item.sold_out = false;
      changed = true;
    }
  }

  for (const user of db.users) {
    if (user.role === "master") {
      if (user.email !== "mariapaularibeiro105@gmail.com") {
        user.email = "mariapaularibeiro105@gmail.com";
        changed = true;
      }
      if (user.password) {
        delete user.password;
        changed = true;
      }
    }
    if (user.email === "burger@loja.com") {
      user.email = "burguer@loja.com";
      changed = true;
    }
  }

  // Pedidos online sem pagamento não ficam no banco local da cozinha.
  const unpaidIds = db.orders.filter((order) => isOnlineUnpaid(order)).map((order) => order.id);
  if (unpaidIds.length > 0) {
    db.orders = db.orders.filter((order) => !unpaidIds.includes(order.id));
    db.order_items = db.order_items.filter((item) => !unpaidIds.includes(item.order_id));
    changed = true;
  }

  return { db, changed };
}

/** Cache em memória quando localStorage falha (Safari privado / quota / PWA). */
let memoryDb: DemoDB | null = null;

function readStorageRaw() {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(DB_KEY);
  } catch {
    return null;
  }
}

function writeStorageRaw(value: string) {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(DB_KEY, value);
    return true;
  } catch {
    return false;
  }
}

function readDb(): DemoDB {
  if (typeof window === "undefined") return seed();

  const raw = readStorageRaw();
  if (raw) {
    try {
      const { db, changed } = migrateDb(JSON.parse(raw) as DemoDB);
      memoryDb = db;
      if (changed) writeStorageRaw(JSON.stringify(db));
      return db;
    } catch {
      // cai no seed abaixo
    }
  }

  if (memoryDb) {
    try {
      const { db, changed } = migrateDb(memoryDb);
      memoryDb = db;
      if (changed) writeStorageRaw(JSON.stringify(db));
      return db;
    } catch {
      // reseeda
    }
  }

  const initial = seed();
  memoryDb = initial;
  writeStorageRaw(JSON.stringify(initial));
  return initial;
}

function writeDb(
  db: DemoDB,
  options?: { persistStoreId?: string; catalogIntent?: boolean; immediate?: boolean },
) {
  memoryDb = db;
  writeStorageRaw(JSON.stringify(db));
  try {
    window.dispatchEvent(new Event("pb-db"));
  } catch {
    // ignore
  }
  try {
    const channel = new BroadcastChannel(CHANNEL);
    channel.postMessage("update");
    channel.close();
  } catch {
    // BroadcastChannel pode não existir em alguns contextos.
  }
  if (options?.persistStoreId) {
    if (options.catalogIntent) markCatalogWrite(options.persistStoreId);
    persistStoreState(options.persistStoreId, {
      catalogIntent: options.catalogIntent,
      immediate: options.immediate,
    });
  }
}

export function subscribeDemoDb(onChange: () => void) {
  const handler = () => onChange();
  window.addEventListener("pb-db", handler);
  window.addEventListener("storage", handler);
  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = handler;
  } catch {
    channel = null;
  }
  return () => {
    window.removeEventListener("pb-db", handler);
    window.removeEventListener("storage", handler);
    channel?.close();
  };
}

function uid(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function getActiveStores() {
  return readDb().stores.filter((store) => store.active);
}

export function getAllStores() {
  return readDb().stores;
}

export function resolveStoreSlug(slug: string) {
  return slug === "burger" ? "burguer" : slug;
}

/** IDs conhecidos quando o aparelho ainda não tem o snapshot remoto. */
export function seedStoreIdForSlug(slug: string) {
  const normalized = resolveStoreSlug(slug);
  if (normalized === "acai") return "store-acai";
  if (normalized === "burguer") return "store-burger";
  return null;
}

function slugMatches(storeSlug: string, requested: string) {
  return resolveStoreSlug(storeSlug) === resolveStoreSlug(requested);
}

export function getStoreBySlug(slug: string) {
  try {
    return readDb().stores.find((store) => slugMatches(store.slug, slug)) ?? null;
  } catch {
    return null;
  }
}

/** Garante lojas seed no aparelho (útil quando o storage local veio vazio/corrompido). */
export function ensureLocalStores() {
  const db = readDb();
  let changed = false;
  if (!db.stores.length) {
    db.stores = structuredClone(SEED_STORES);
    changed = true;
  }
  for (const seedStore of SEED_STORES) {
    const exists = db.stores.some(
      (store) =>
        store.id === seedStore.id ||
        slugMatches(store.slug, seedStore.slug),
    );
    if (!exists) {
      db.stores.push(structuredClone(seedStore));
      changed = true;
    }
  }
  if (changed) writeDb(db);
  return db.stores;
}

export function getStoreCatalog(
  slug: string,
  options?: {
    includeSoldOut?: boolean;
    includeInactive?: boolean;
    includeUnavailableOptions?: boolean;
  },
): StoreCatalog | null {
  const db = readDb();
  const store = db.stores.find((item) => slugMatches(item.slug, slug) && item.active);
  if (!store) return null;

  const categories = db.categories
    .filter((item) => item.store_id === store.id && item.active)
    .sort((a, b) => a.order - b.order);

  const products = attachCatalogOptions(
    db.products.filter(
      (item) =>
        item.store_id === store.id &&
        (options?.includeInactive || item.active) &&
        (options?.includeSoldOut || !productIsSoldOut(item)),
    ),
    db,
    // Cardápio público: esconde complemento esgotado. Admin (includeInactive) vê todos.
    {
      includeUnavailable: Boolean(
        options?.includeUnavailableOptions ?? options?.includeInactive,
      ),
    },
  );

  return {
    store,
    categories,
    products,
    neighborhoods: db.neighborhoods.filter((item) => item.store_id === store.id),
    couriers: db.couriers.filter(
      (item) =>
        item.store_id === store.id &&
        (options?.includeInactive || options?.includeSoldOut || item.active),
    ),
    coupons: db.coupons.filter((item) => item.store_id === store.id && item.active),
  };
}

export function getOrdersByStore(storeId: string): OrderWithDetails[] {
  const db = readDb();
  return db.orders
    .filter((order) => order.store_id === storeId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((order) => hydrateOrder(db, order));
}

export function getOrderById(orderId: string): OrderWithDetails | null {
  const db = readDb();
  const order = db.orders.find((item) => item.id === orderId);
  if (order) return hydrateOrder(db, order);
  const pending = readPendingPayOrders().find((item) => item.id === orderId);
  return pending ?? null;
}

function persistOrder(order: OrderWithDetails) {
  if (typeof window === "undefined") return;
  void fetch("/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(order),
  }).catch(() => undefined);
}

function snapshotForStore(db: DemoDB, storeId: string): StoreSnapshot {
  const groupIds = new Set(
    db.complement_groups.filter((item) => item.store_id === storeId).map((item) => item.id),
  );
  return {
    stores: db.stores.filter((item) => item.id === storeId),
    categories: db.categories.filter((item) => item.store_id === storeId),
    products: db.products.filter((item) => item.store_id === storeId),
    product_options: db.product_options.filter((item) => item.store_id === storeId),
    option_items: db.option_items.filter((item) =>
      db.product_options.some(
        (option) => option.id === item.option_id && option.store_id === storeId,
      ),
    ),
    complement_groups: db.complement_groups.filter((item) => item.store_id === storeId),
    complement_items: db.complement_items.filter((item) => groupIds.has(item.group_id)),
    product_complement_groups: db.product_complement_groups.filter((item) =>
      groupIds.has(item.group_id),
    ),
    neighborhoods: db.neighborhoods.filter((item) => item.store_id === storeId),
    couriers: db.couriers.filter((item) => item.store_id === storeId),
    coupons: db.coupons.filter((item) => item.store_id === storeId),
    reviews: (db.reviews ?? []).filter((item) => item.store_id === storeId),
  };
}

let persistStoreTimer: number | null = null;
const persistQueue = new Map<string, { catalogIntent: boolean }>();
const recentStatusWrite = new Map<string, number>();
const recentCatalogWrite = new Map<string, number>();

function markStatusWrite(storeId: string) {
  recentStatusWrite.set(storeId, Date.now());
}

function shouldProtectLocalStatus(storeId: string) {
  const writtenAt = recentStatusWrite.get(storeId) ?? 0;
  return Date.now() - writtenAt < 15_000;
}

function markCatalogWrite(storeId: string) {
  recentCatalogWrite.set(storeId, Date.now());
}

/** Evita o pull remoto apagar o que a loja acabou de salvar (ex.: vários complementos). */
function shouldProtectLocalCatalog(storeId: string) {
  const writtenAt = recentCatalogWrite.get(storeId) ?? 0;
  return Date.now() - writtenAt < 60_000;
}

export function isRecentCatalogWrite(storeId: string) {
  return shouldProtectLocalCatalog(storeId);
}

async function pushStoreState(storeId: string, catalogIntent: boolean, attempt = 0) {
  if (typeof window === "undefined") return;
  const db = readDb();
  const store = db.stores.find((item) => item.id === storeId);
  if (!store) return;
  try {
    const response = await fetch("/api/store-state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        storeId: store.id,
        data: snapshotForStore(db, store.id),
        catalogIntent,
      }),
    });
    const payload = (await response.json().catch(() => null)) as { remote?: boolean } | null;
    if (response.ok && payload?.remote) return;
  } catch {
    // tenta de novo abaixo
  }
  if (attempt >= 3) return;
  window.setTimeout(() => {
    void pushStoreState(storeId, catalogIntent, attempt + 1);
  }, 700 * (attempt + 1));
}

function persistStoreState(
  storeId: string,
  options?: { catalogIntent?: boolean; immediate?: boolean },
) {
  if (typeof window === "undefined" || !storeId) return;
  const previous = persistQueue.get(storeId);
  persistQueue.set(storeId, {
    catalogIntent: Boolean(previous?.catalogIntent || options?.catalogIntent),
  });
  const flush = () => {
    const jobs = [...persistQueue.entries()];
    persistQueue.clear();
    persistStoreTimer = null;
    for (const [id, job] of jobs) {
      void pushStoreState(id, job.catalogIntent);
    }
  };
  if (options?.immediate) {
    if (persistStoreTimer) window.clearTimeout(persistStoreTimer);
    flush();
    return;
  }
  if (persistStoreTimer) window.clearTimeout(persistStoreTimer);
  persistStoreTimer = window.setTimeout(flush, 400);
}

function hydrateOrder(db: DemoDB, order: Order): OrderWithDetails {
  return {
    ...order,
    items: db.order_items.filter((item) => item.order_id === order.id),
    neighborhood:
      db.neighborhoods.find((item) => item.id === order.neighborhood_id) ?? null,
    courier: db.couriers.find((item) => item.id === order.courier_id) ?? null,
  };
}

export function createOrder(payload: CheckoutPayload): OrderWithDetails {
  const db = readDb();
  const store = db.stores.find((item) => item.id === payload.storeId);
  const onlinePay =
    payload.paymentMethod === "picpay" ||
    payload.paymentMethod === "pix" ||
    payload.paymentMethod === "card_online";
  const scheduled = Boolean(payload.scheduled_for);
  const autoAccept = Boolean(
    store &&
      store.auto_accept_orders &&
      storeIsReceivingOrders(store) &&
      !onlinePay &&
      !scheduled,
  );
  const displayNumber =
    Math.max(
      0,
      ...db.orders
        .filter((item) => item.store_id === payload.storeId)
        .map((item) => item.display_number ?? 0),
    ) + 1;
  const order: Order = {
    id: uid("ord"),
    store_id: payload.storeId,
    customer_name: payload.customerName,
    customer_phone: payload.customerPhone,
    order_type: payload.orderType,
    address: payload.address,
    neighborhood_id: payload.neighborhoodId,
    payment_method: payload.paymentMethod,
    change_for: payload.changeFor,
    status: autoAccept ? "preparing" : "pending",
    total_amount: payload.totalAmount,
    courier_id: null,
    notes: payload.notes,
    created_at: new Date().toISOString(),
    coupon_code: payload.couponCode ?? null,
    discount: payload.discount ?? 0,
    display_number: displayNumber,
    customer_document: payload.customerDocument ?? null,
    customer_email: payload.customerEmail ?? null,
    payment_detail: payload.paymentDetail ?? null,
    payment_status: onlinePay ? "pending" : "awaiting_delivery",
    scheduled_for: payload.scheduled_for ?? null,
  };

  const items: OrderItem[] = payload.items.map((item) => ({
    id: uid("item"),
    order_id: order.id,
    product_id: item.productId,
    product_name: item.name,
    quantity: item.quantity,
    unit_price: item.unitPrice,
    observation: item.observation || null,
    options_selected_json: item.optionsSelected,
  }));

  db.orders.unshift(order);
  db.order_items.push(...items);
  writeDb(db);
  const hydrated = hydrateOrder(db, order);
  void persistOrder(hydrated);
  return hydrated;
}

export function updateOrderStatus(orderId: string, status: OrderStatus) {
  const db = readDb();
  const order = db.orders.find((item) => item.id === orderId);
  if (!order) return null;
  if (order.status === "cancelled" && status !== "cancelled") return hydrateOrder(db, order);
  order.status = status;
  if (status !== "cancelled") {
    order.cancel_reason = null;
    order.cancelled_at = null;
  }
  writeDb(db);
  const hydrated = hydrateOrder(db, order);
  void persistOrder(hydrated);
  return hydrated;
}

export function cancelOrder(orderId: string, reason?: string | null) {
  const db = readDb();
  const order = db.orders.find((item) => item.id === orderId);
  if (!order) return null;
  order.status = "cancelled";
  order.cancel_reason = reason?.trim() || order.cancel_reason || "Cancelado pela loja";
  order.cancelled_at = order.cancelled_at ?? new Date().toISOString();
  writeDb(db);
  const hydrated = hydrateOrder(db, order);
  void persistOrder(hydrated);
  return hydrated;
}

export function assignCourier(orderId: string, courierId: string | null) {
  const db = readDb();
  const order = db.orders.find((item) => item.id === orderId);
  if (!order) return null;
  order.courier_id = courierId;
  writeDb(db);
  const hydrated = hydrateOrder(db, order);
  void persistOrder(hydrated);
  return hydrated;
}

export function createTestDeliveryOrder(storeSlug: string) {
  const catalog = getStoreCatalog(storeSlug);
  if (!catalog) return null;
  const product = catalog.products[0];
  const neighborhood = catalog.neighborhoods[0];
  return createOrder({
    storeId: catalog.store.id,
    customerName: "Cliente Teste",
    customerPhone: "13988880000",
    orderType: "delivery",
    address: "Rua das Palmeiras, 120",
    neighborhoodId: neighborhood?.id ?? null,
    paymentMethod: "pix",
    changeFor: null,
    notes: "Pedido teste para acompanhar o andamento",
    items: product
      ? [
          {
            id: crypto.randomUUID(),
            productId: product.id,
            name: product.name,
            quantity: 1,
            unitPrice: productSellingPrice(product),
            observation: "",
            optionsSelected: [],
          },
        ]
      : [],
    totalAmount: (product ? productSellingPrice(product) : 0) + (neighborhood?.delivery_fee ?? 0),
  });
}

export function demoLogin(email: string, password: string) {
  const typed = email.trim().toLowerCase();
  const normalized = typed === "burger@loja.com" ? "burguer@loja.com" : typed;
  const pass = password.trim();
  const user = readDb().users.find(
    (item) =>
      item.role !== "master" &&
      item.email.toLowerCase() === normalized &&
      item.password === pass,
  );
  if (!user) return null;
  const session = {
    email: user.email,
    role: user.role,
    storeId: user.store_id,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  document.cookie = `pb_session=${encodeURIComponent(JSON.stringify(session))}; path=/; max-age=604800`;
  return session;
}

export function demoLogout() {
  localStorage.removeItem(SESSION_KEY);
  document.cookie = "pb_session=; path=/; max-age=0";
}

export function getDemoSession() {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as {
      email: string;
      role: "admin" | "master";
      storeId: string | null;
    };
  } catch {
    return null;
  }
}

export function upsertStore(input: Partial<Store> & { name: string; slug: string }) {
  const db = readDb();
  const existing = input.id ? db.stores.find((item) => item.id === input.id) : null;
  let storeId = existing?.id;
  if (existing) {
    Object.assign(existing, input);
  } else {
    storeId = uid("store");
    db.stores.push({
      id: storeId,
      name: input.name,
      slug: input.slug,
      logo_url: input.logo_url ?? null,
      primary_color: input.primary_color ?? "#f59e0b",
      pix_key: input.pix_key ?? "",
      picpay_user: input.picpay_user ?? "",
      picpay_api: input.picpay_api ?? false,
      hours: input.hours ?? "11:00–22:00",
      weekly_hours: input.weekly_hours ?? defaultWeeklyHours(input.hours ?? "11:00–22:00"),
      menu_layout: input.menu_layout ?? "list",
      kitchen_beeps: input.kitchen_beeps ?? 3,
      kitchen_volume: input.kitchen_volume ?? 10,
      loyalty: input.loyalty ?? defaultLoyaltySettings(),
      accepting_orders: input.accepting_orders ?? true,
      force_open: input.force_open ?? false,
      active: input.active ?? true,
      created_at: new Date().toISOString(),
    });
  }
  writeDb(db, { persistStoreId: storeId });
  return db.stores;
}

export function patchStore(storeId: string, patch: Partial<Store>) {
  const db = readDb();
  const store = db.stores.find((item) => item.id === storeId);
  if (!store) return null;
  const statusKeys = new Set(["accepting_orders", "paused_high_demand", "force_open"]);
  const keys = Object.keys(patch);
  const statusOnly =
    keys.length > 0 && keys.every((key) => statusKeys.has(key));
  if (keys.some((key) => statusKeys.has(key))) {
    markStatusWrite(storeId);
  }
  Object.assign(store, syncPrinterSettingsPatch(patch));
  writeDb(db, {
    persistStoreId: storeId,
    catalogIntent: !statusOnly,
    immediate: !statusOnly,
  });
  return store;
}

export function setAutoAcceptOrders(storeId: string, enabled: boolean) {
  return patchStore(storeId, { auto_accept_orders: enabled });
}

export function setStoreActive(storeId: string, active: boolean) {
  return patchStore(storeId, { active });
}

export function setAcceptingOrders(storeId: string, accepting: boolean) {
  return patchStore(
    storeId,
    accepting
      ? { accepting_orders: true }
      : { accepting_orders: false, paused_high_demand: false, force_open: false },
  );
}

export function setPausedHighDemand(storeId: string, paused: boolean) {
  return patchStore(
    storeId,
    paused
      ? { paused_high_demand: true, accepting_orders: true }
      : { paused_high_demand: false },
  );
}

export function createStoreAdmin(storeId: string, email: string, password: string) {
  const db = readDb();
  const normalized = email.trim().toLowerCase();
  if (db.users.some((item) => item.email.toLowerCase() === normalized)) {
    return { ok: false as const, error: "Este e-mail já está cadastrado." };
  }
  db.users.push({
    id: uid("user"),
    user_id: uid("user"),
    store_id: storeId,
    role: "admin",
    email: normalized,
    password,
  });
  writeDb(db);
  return { ok: true as const };
}

export function updateStoreAdmin(
  userId: string,
  patch: { email?: string; password?: string },
) {
  const db = readDb();
  const user = db.users.find((item) => item.id === userId && item.role === "admin");
  if (!user) return { ok: false as const, error: "Usuário não encontrado." };
  if (patch.email) {
    const normalized = patch.email.trim().toLowerCase();
    const taken = db.users.some(
      (item) => item.id !== userId && item.email.toLowerCase() === normalized,
    );
    if (taken) return { ok: false as const, error: "Este e-mail já está cadastrado." };
    user.email = normalized;
  }
  if (patch.password) user.password = patch.password;
  writeDb(db);
  return { ok: true as const };
}

export function removeStoreAdmin(userId: string) {
  const db = readDb();
  const user = db.users.find((item) => item.id === userId && item.role === "admin");
  if (!user) return { ok: false as const, error: "Usuário não encontrado." };
  db.users = db.users.filter((item) => item.id !== userId);
  writeDb(db);
  return { ok: true as const };
}

export function saveCategory(category: Category) {
  const db = readDb();
  const existing = db.categories.find((item) => item.id === category.id);
  if (existing) Object.assign(existing, category);
  else db.categories.push(category);
  writeDb(db, { persistStoreId: category.store_id, catalogIntent: true });
}

export function saveProduct(product: Product) {
  const db = readDb();
  const next = normalizeProductDiscount(normalizeProductStock(product));
  const existing = db.products.find((item) => item.id === next.id);
  if (existing) Object.assign(existing, next);
  else db.products.push(next);
  writeDb(db, { persistStoreId: next.store_id, catalogIntent: true });
}

export function removeProduct(productId: string) {
  const db = readDb();
  const product = db.products.find((item) => item.id === productId);
  db.products = db.products.filter((item) => item.id !== productId);
  db.product_complement_groups = (db.product_complement_groups ?? []).filter(
    (item) => item.product_id !== productId,
  );
  db.product_options = db.product_options.filter((item) => item.product_id !== productId);
  const optionIds = new Set(db.product_options.map((item) => item.id));
  db.option_items = db.option_items.filter((item) => optionIds.has(item.option_id));
  writeDb(db, { persistStoreId: product?.store_id, catalogIntent: true });
}

export function saveNeighborhood(neighborhood: Neighborhood) {
  const db = readDb();
  const existing = db.neighborhoods.find((item) => item.id === neighborhood.id);
  if (existing) Object.assign(existing, neighborhood);
  else db.neighborhoods.push(neighborhood);
  writeDb(db, { persistStoreId: neighborhood.store_id, catalogIntent: true });
}

export function removeNeighborhood(id: string) {
  const db = readDb();
  const neighborhood = db.neighborhoods.find((item) => item.id === id);
  db.neighborhoods = db.neighborhoods.filter((item) => item.id !== id);
  writeDb(db, { persistStoreId: neighborhood?.store_id, catalogIntent: true });
}

export function saveCourier(courier: Courier) {
  const db = readDb();
  const existing = db.couriers.find((item) => item.id === courier.id);
  if (existing) Object.assign(existing, courier);
  else db.couriers.push(courier);
  writeDb(db, { persistStoreId: courier.store_id, catalogIntent: true, immediate: true });
}

export function removeCourier(id: string) {
  const db = readDb();
  const courier = db.couriers.find((item) => item.id === id);
  db.couriers = db.couriers.filter((item) => item.id !== id);
  for (const order of db.orders) {
    if (order.courier_id === id) order.courier_id = null;
  }
  writeDb(db, { persistStoreId: courier?.store_id, catalogIntent: true, immediate: true });
}

export function savePixKey(storeId: string, pixKey: string) {
  patchStore(storeId, { pix_key: pixKey });
}

export function saveComplementGroup(group: ComplementGroup, items: ComplementItem[]) {
  const db = readDb();
  const existing = db.complement_groups.find((item) => item.id === group.id);
  const nextGroup: ComplementGroup = {
    ...group,
    name: group.name.trim() || "Complementos",
    min_quantity: Math.max(0, group.min_quantity),
    max_quantity: Math.max(group.min_quantity, group.max_quantity),
    is_required: group.is_required || group.min_quantity > 0,
    created_at: existing?.created_at || group.created_at || new Date().toISOString(),
  };
  if (existing) Object.assign(existing, nextGroup);
  else db.complement_groups.push(nextGroup);
  db.complement_items = db.complement_items.filter((item) => item.group_id !== group.id);
  db.complement_items.push(
    ...items
      .filter((item) => item.name.trim())
      .map((item) => ({
        ...item,
        group_id: group.id,
        name: item.name.trim(),
        description: item.description?.trim() || "",
        is_available: item.is_available !== false,
      })),
  );
  // Limpa legado para a migração não “ressuscitar” itens apagados.
  db.product_options = db.product_options.filter((item) => item.id !== group.id);
  db.option_items = db.option_items.filter((item) => item.option_id !== group.id);
  writeDb(db, { persistStoreId: group.store_id, catalogIntent: true });
}

export function removeComplementGroup(groupId: string) {
  const db = readDb();
  const group = db.complement_groups.find((item) => item.id === groupId);
  db.complement_groups = db.complement_groups.filter((item) => item.id !== groupId);
  db.complement_items = db.complement_items.filter((item) => item.group_id !== groupId);
  db.product_complement_groups = db.product_complement_groups.filter(
    (item) => item.group_id !== groupId,
  );
  db.product_options = db.product_options.filter((item) => item.id !== groupId);
  db.option_items = db.option_items.filter((item) => item.option_id !== groupId);
  writeDb(db, { persistStoreId: group?.store_id, catalogIntent: true });
}

/**
 * Cria um grupo separado (cópia) com os mesmos itens.
 * Use para ter os mesmos ml/nomes com preços diferentes por produto.
 */
export function duplicateComplementGroup(
  groupId: string,
  options?: {
    name?: string;
    /** Produto que passa a usar só a cópia (sai do grupo original). */
    forProductId?: string;
    productName?: string;
  },
) {
  const db = readDb();
  const source = db.complement_groups.find((item) => item.id === groupId);
  if (!source) return null;

  const newId = crypto.randomUUID();
  const name =
    options?.name?.trim() ||
    (options?.productName?.trim()
      ? `${source.name} · ${options.productName.trim()}`
      : `${source.name} (cópia)`);

  db.complement_groups.push({
    ...source,
    id: newId,
    name,
    created_at: new Date().toISOString(),
  });

  const sourceItems = db.complement_items.filter((item) => item.group_id === groupId);
  for (const item of sourceItems) {
    db.complement_items.push({
      ...item,
      id: crypto.randomUUID(),
      group_id: newId,
    });
  }

  if (options?.forProductId) {
    let replaced = false;
    db.product_complement_groups = db.product_complement_groups.map((link) => {
      if (link.product_id === options.forProductId && link.group_id === groupId) {
        replaced = true;
        return { product_id: link.product_id, group_id: newId };
      }
      return link;
    });
    if (!replaced) {
      db.product_complement_groups.push({
        product_id: options.forProductId,
        group_id: newId,
      });
    }
  }

  writeDb(db, { persistStoreId: source.store_id, catalogIntent: true });
  return newId;
}

export function setProductComplementGroups(
  productId: string,
  storeId: string,
  groupIds: string[],
) {
  const db = readDb();
  const unique = [...new Set(groupIds)];
  const previous = new Map(
    db.product_complement_groups
      .filter((item) => item.product_id === productId)
      .map((item) => [item.group_id, item]),
  );
  db.product_complement_groups = [
    ...db.product_complement_groups.filter((item) => item.product_id !== productId),
    ...unique.map((group_id) => {
      const prev = previous.get(group_id);
      const next: ProductComplementGroup = { product_id: productId, group_id };
      if (typeof prev?.min_quantity === "number") next.min_quantity = prev.min_quantity;
      if (typeof prev?.max_quantity === "number") next.max_quantity = prev.max_quantity;
      return next;
    }),
  ];
  writeDb(db, { persistStoreId: storeId, catalogIntent: true });
}

/** Min/máx de um grupo só para este produto (não altera o grupo global). */
export function setProductComplementLimits(
  productId: string,
  groupId: string,
  storeId: string,
  limits: { min_quantity: number; max_quantity: number },
) {
  const db = readDb();
  const min = Math.max(0, Math.floor(Number(limits.min_quantity) || 0));
  const max = Math.max(min, Math.floor(Number(limits.max_quantity) || 0) || min);
  let found = false;
  db.product_complement_groups = db.product_complement_groups.map((link) => {
    if (link.product_id !== productId || link.group_id !== groupId) return link;
    found = true;
    return { ...link, min_quantity: min, max_quantity: max };
  });
  if (!found) {
    db.product_complement_groups.push({
      product_id: productId,
      group_id: groupId,
      min_quantity: min,
      max_quantity: max,
    });
  }
  writeDb(db, { persistStoreId: storeId, catalogIntent: true });
}

export function getProductComplementLink(productId: string, groupId: string) {
  const db = readDb();
  return (
    db.product_complement_groups.find(
      (item) => item.product_id === productId && item.group_id === groupId,
    ) ?? null
  );
}

export function getComplementGroupsByStore(storeId: string) {
  const db = readDb();
  return db.complement_groups
    .filter((item) => item.store_id === storeId)
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
    .map((group) => ({
      ...group,
      items: db.complement_items.filter((item) => item.group_id === group.id),
      product_count: db.product_complement_groups.filter((item) => item.group_id === group.id)
        .length,
    }));
}

/** @deprecated use saveComplementGroup + setProductComplementGroups */
export function saveProductOption(option: ProductOption, items: OptionItem[]) {
  saveComplementGroup(
    {
      id: option.id,
      store_id: option.store_id,
      name: option.title,
      min_quantity: option.min_choices,
      max_quantity: option.max_choices,
      is_required: option.min_choices > 0,
      created_at: new Date().toISOString(),
    },
    items.map((item) => ({
      id: item.id,
      group_id: option.id,
      name: item.name,
      price: item.price,
      description: item.description ?? "",
      is_available: !item.sold_out,
    })),
  );
  const db = readDb();
  const exists = db.product_complement_groups.some(
    (item) => item.product_id === option.product_id && item.group_id === option.id,
  );
  if (!exists) {
    setProductComplementGroups(
      option.product_id,
      option.store_id,
      [
        ...db.product_complement_groups
          .filter((item) => item.product_id === option.product_id)
          .map((item) => item.group_id),
        option.id,
      ],
    );
  }
}

export function removeProductOption(optionId: string) {
  removeComplementGroup(optionId);
}

export function getStoreUsers(storeId?: string) {
  const db = readDb();
  return storeId
    ? db.users.filter((item) => item.store_id === storeId)
    : db.users;
}

export function mergeRemoteStore(snapshot: StoreSnapshot) {
  if (!snapshot.stores?.length) return;
  const db = readDb();
  const storeId = snapshot.stores[0].id;
  // Tira demos do local e do remoto antes de comparar riqueza (evita reenviar seed).
  purgeDemoComplements({
    complement_groups: db.complement_groups,
    complement_items: db.complement_items,
    product_complement_groups: db.product_complement_groups,
    product_options: db.product_options,
    option_items: db.option_items,
  });
  const incomingClean = structuredClone(snapshot);
  incomingClean.complement_groups = incomingClean.complement_groups ?? [];
  incomingClean.complement_items = incomingClean.complement_items ?? [];
  incomingClean.product_complement_groups = incomingClean.product_complement_groups ?? [];
  purgeDemoComplements({
    complement_groups: incomingClean.complement_groups,
    complement_items: incomingClean.complement_items,
    product_complement_groups: incomingClean.product_complement_groups,
    product_options: incomingClean.product_options,
    option_items: incomingClean.option_items,
  });
  const localSnapshot = snapshotForStore(db, storeId);
  // Protege catálogo local rico + complementos contra snapshot pobre/vazio.
  let guarded = protectRicherCatalog(localSnapshot, incomingClean, storeId);
  guarded = protectComplements(localSnapshot, guarded, storeId);
  const pushLocalCatalog =
    guarded !== incomingClean &&
    (isSeedLikeCatalog(incomingClean, storeId) ||
      complementLocalRicher(localSnapshot, incomingClean, storeId));
  const replace = <T extends { id: string }>(current: T[], incoming: T[]) => {
    const kept = current.filter((item) => {
      if ("store_id" in item) return (item as T & { store_id: string }).store_id !== storeId;
      return !incoming.some((next) => next.id === item.id);
    });
    return [...kept, ...incoming];
  };
  const incoming = guarded.stores[0];
  const local = db.stores.find((store) => store.id === storeId);
  const catalogGuard = shouldProtectLocalCatalog(storeId);
  const remoteStore =
    local && shouldProtectLocalStatus(storeId)
      ? {
          ...incoming,
          accepting_orders: local.accepting_orders,
          paused_high_demand: local.paused_high_demand,
          force_open: local.force_open,
        }
      : incoming;
  if (local && catalogGuard) {
    if (!shouldProtectLocalStatus(storeId)) {
      local.accepting_orders = incoming.accepting_orders;
      local.paused_high_demand = incoming.paused_high_demand;
      local.force_open = incoming.force_open;
    }
  } else if (local) {
    Object.assign(local, remoteStore, {
      hours: remoteStore.hours || local.hours,
      weekly_hours: remoteStore.weekly_hours ?? local.weekly_hours,
      logo_url: preferMediaUrl(local.logo_url, remoteStore.logo_url),
      cover_url: preferMediaUrl(local.cover_url, remoteStore.cover_url) ?? undefined,
    });
  } else {
    const bySlug = db.stores.find(
      (store) => resolveStoreSlug(store.slug) === resolveStoreSlug(remoteStore.slug),
    );
    if (bySlug) {
      // Atualiza a loja local (seed) com os dados remotos, preservando o vínculo por slug.
      Object.assign(bySlug, remoteStore, {
        id: remoteStore.id || bySlug.id,
        logo_url: preferMediaUrl(bySlug.logo_url, remoteStore.logo_url),
        cover_url: preferMediaUrl(bySlug.cover_url, remoteStore.cover_url) ?? undefined,
      });
    } else {
      db.stores.push({ ...remoteStore });
    }
  }
  const localCouriers = (db.couriers ?? []).filter((item) => item.store_id === storeId);
  const incomingCouriers = guarded.couriers ?? [];
  const keepLocalCouriers =
    catalogGuard || localCouriers.length > incomingCouriers.length;
  let pushCouriers =
    localCouriers.length > incomingCouriers.length ||
    (catalogGuard && localCouriers.length !== incomingCouriers.length);

  const localNeighborhoods = (db.neighborhoods ?? []).filter((item) => item.store_id === storeId);
  const incomingNeighborhoods = guarded.neighborhoods ?? [];
  const keepLocalNeighborhoods =
    catalogGuard || localNeighborhoods.length > incomingNeighborhoods.length;
  const pushNeighborhoods =
    localNeighborhoods.length > incomingNeighborhoods.length ||
    (catalogGuard && localNeighborhoods.length !== incomingNeighborhoods.length);

  if (!catalogGuard) {
    db.categories = replace(db.categories, guarded.categories ?? []);
    const localProductMedia = new Map(
      db.products
        .filter((item) => item.store_id === storeId)
        .map((item) => [item.id, item.image_url] as const),
    );
    const mergedProducts = (guarded.products ?? []).map((product) => ({
      ...product,
      image_url: preferMediaUrl(localProductMedia.get(product.id), product.image_url),
    }));
    db.products = replace(db.products, mergedProducts);
    db.product_options = replace(db.product_options, guarded.product_options ?? []);
    db.option_items = [
      ...db.option_items.filter(
        (item) =>
          !db.product_options.some(
            (option) => option.id === item.option_id && option.store_id === storeId,
          ),
      ),
      ...(guarded.option_items ?? []),
    ];
  }

  const incomingGroups = guarded.complement_groups ?? [];
  const localGroups = (db.complement_groups ?? []).filter((item) => item.store_id === storeId);
  const localCompScore = complementRichness(localSnapshot, storeId);
  const incomingCompScore = complementRichness(guarded, storeId);
  // Pull atrasado (ainda com “só Nutella”) não pode apagar o cadastro local recente/mais completo.
  const keepLocalComplements =
    catalogGuard || localCompScore > incomingCompScore;
  const pushComplements =
    localCompScore > incomingCompScore ||
    (catalogGuard && localCompScore !== incomingCompScore);

  if (!keepLocalComplements) {
    // Nunca trocar grupos locais por lista vazia.
    if (incomingGroups.length > 0 || localGroups.length === 0) {
      db.complement_groups = replace(db.complement_groups ?? [], incomingGroups);
    }

    const groupIdsAfter = new Set(
      (db.complement_groups ?? [])
        .filter((item) => item.store_id === storeId)
        .map((item) => item.id),
    );
    const incomingItems = (guarded.complement_items ?? []).filter((item) =>
      groupIdsAfter.has(item.group_id),
    );
    const localItems = (db.complement_items ?? []).filter((item) =>
      groupIdsAfter.has(item.group_id),
    );
    if (incomingItems.length > 0 || localItems.length === 0) {
      db.complement_items = [
        ...(db.complement_items ?? []).filter((item) => !groupIdsAfter.has(item.group_id)),
        ...incomingItems,
      ];
    }

    const incomingLinks = (guarded.product_complement_groups ?? []).filter((item) =>
      groupIdsAfter.has(item.group_id),
    );
    const localLinks = (db.product_complement_groups ?? []).filter((item) =>
      groupIdsAfter.has(item.group_id),
    );
    if (incomingLinks.length > 0 || localLinks.length === 0) {
      db.product_complement_groups = [
        ...(db.product_complement_groups ?? []).filter(
          (item) => !groupIdsAfter.has(item.group_id),
        ),
        ...incomingLinks,
      ];
    }
  }

  migrateLegacyOptionsToGlobal({
    product_options: db.product_options,
    option_items: db.option_items,
    complement_groups: db.complement_groups,
    complement_items: db.complement_items,
    product_complement_groups: db.product_complement_groups,
  });

  if (!keepLocalNeighborhoods) {
    db.neighborhoods = replace(db.neighborhoods, incomingNeighborhoods);
  }
  // Recalcula na hora de gravar: um cadastro durante o pull não pode ser apagado.
  const liveGuard = shouldProtectLocalCatalog(storeId);
  const liveCouriers = (db.couriers ?? []).filter((item) => item.store_id === storeId);
  if (liveGuard || liveCouriers.length > incomingCouriers.length) {
    if (liveCouriers.length !== incomingCouriers.length) pushCouriers = true;
  } else {
    const byId = new Map(incomingCouriers.map((item) => [item.id, item]));
    for (const item of liveCouriers) {
      if (!byId.has(item.id)) byId.set(item.id, item);
    }
    const mergedCouriers = [...byId.values()];
    if (mergedCouriers.length > incomingCouriers.length) pushCouriers = true;
    db.couriers = replace(db.couriers, mergedCouriers);
  }
  if (!catalogGuard) {
    db.coupons = replace(db.coupons, guarded.coupons ?? []);
  }
  if (guarded.reviews) {
    db.reviews = replace(db.reviews ?? [], guarded.reviews);
  }
  const merged = db.stores.find((store) => store.id === storeId);
  if (merged?.slug === "burger") merged.slug = "burguer";
  if (merged?.logo_url === "/stores/burger.svg") merged.logo_url = "/stores/burguer.svg";
  let forcePrepPersist = false;
  if (merged && (typeof merged.prep_minutes !== "number" || merged.prep_minutes === 45)) {
    merged.prep_minutes = 25;
    forcePrepPersist = true;
  }
  writeDb(db, {
    persistStoreId:
      pushLocalCatalog ||
      forcePrepPersist ||
      pushComplements ||
      pushCouriers ||
      pushNeighborhoods
        ? storeId
        : undefined,
    catalogIntent:
      pushLocalCatalog || pushComplements || pushCouriers || pushNeighborhoods,
  });
}

function complementLocalRicher(
  local: StoreSnapshot,
  incoming: StoreSnapshot,
  storeId: string,
) {
  return protectComplements(local, incoming, storeId) !== incoming;
}

/** @deprecated mantido só para recuperação manual; não roda sozinho. */
function restoreSeedComplementsIfEmpty(db: DemoDB, storeId: string) {
  if ((db.complement_groups ?? []).some((item) => item.store_id === storeId)) {
    return false;
  }
  const store = db.stores.find((item) => item.id === storeId);
  if (!store) return false;
  const seedStore = SEED_STORES.find(
    (item) => resolveStoreSlug(item.slug) === resolveStoreSlug(store.slug),
  );
  if (!seedStore) return false;
  const seedGroups = SEED_COMPLEMENT_GROUPS.filter((item) => item.store_id === seedStore.id);
  if (seedGroups.length === 0) return false;

  for (const group of seedGroups) {
    db.complement_groups.push({ ...structuredClone(group), store_id: storeId });
  }
  const seedGroupIds = new Set(seedGroups.map((item) => item.id));
  for (const item of SEED_COMPLEMENT_ITEMS.filter((entry) => seedGroupIds.has(entry.group_id))) {
    db.complement_items.push(structuredClone(item));
  }

  const localProducts = db.products.filter((item) => item.store_id === storeId);
  const byName = new Map(
    localProducts.map((item) => [item.name.trim().toLowerCase(), item.id]),
  );
  for (const link of SEED_PRODUCT_COMPLEMENT_GROUPS) {
    if (!seedGroupIds.has(link.group_id)) continue;
    if (localProducts.some((item) => item.id === link.product_id)) {
      db.product_complement_groups.push({ ...link });
      continue;
    }
    const seedProduct = SEED_PRODUCTS.find((item) => item.id === link.product_id);
    if (!seedProduct) continue;
    const localId = byName.get(seedProduct.name.trim().toLowerCase());
    if (localId) {
      db.product_complement_groups.push({
        product_id: localId,
        group_id: link.group_id,
      });
    }
  }
  return true;
}

export function mergeRemoteOrders(orders: OrderWithDetails[]) {
  if (orders.length === 0) return;
  const db = readDb();
  let touchedMain = false;
  for (const incoming of orders) {
    if (isOnlineUnpaid(incoming)) {
      upsertPendingPayOrder(incoming);
      const existed = db.orders.some((item) => item.id === incoming.id);
      if (existed) {
        db.orders = db.orders.filter((item) => item.id !== incoming.id);
        db.order_items = db.order_items.filter((item) => item.order_id !== incoming.id);
        touchedMain = true;
      }
      continue;
    }

    removePendingPayOrder(incoming.id);
    const { items, neighborhood: _n, courier: _c, ...plain } = incoming;
    const existing = db.orders.find((item) => item.id === incoming.id);
    if (existing) Object.assign(existing, plain);
    else db.orders.unshift(plain);
    db.order_items = db.order_items.filter((item) => item.order_id !== incoming.id);
    db.order_items.push(...items);
    touchedMain = true;
  }
  if (touchedMain) writeDb(db);
}

export function getOrdersByPhone(storeId: string, phone: string) {
  const digits = phone.replace(/\D/g, "");
  return getOrdersByStore(storeId).filter(
    (order) => order.customer_phone.replace(/\D/g, "") === digits,
  );
}

export function eraseOrdersByPhone(storeId: string, phone: string) {
  const digits = phone.replace(/\D/g, "");
  const db = readDb();
  const removeIds = db.orders
    .filter(
      (order) =>
        order.store_id === storeId && order.customer_phone.replace(/\D/g, "") === digits,
    )
    .map((order) => order.id);
  db.orders = db.orders.filter((order) => !removeIds.includes(order.id));
  db.order_items = db.order_items.filter((item) => !removeIds.includes(item.order_id));
  writeDb(db);
  return removeIds.length;
}

export function setProductSoldOut(productId: string, soldOut: boolean) {
  const db = readDb();
  const product = db.products.find((item) => item.id === productId);
  if (!product) return;
  product.sold_out = soldOut;
  if (product.track_stock) {
    product.stock_qty = soldOut ? 0 : Math.max(1, product.stock_qty ?? 1);
  }
  writeDb(db, { persistStoreId: product.store_id, catalogIntent: true });
}

export function saveCoupon(coupon: Coupon) {
  const db = readDb();
  const existing = db.coupons.find((item) => item.id === coupon.id);
  if (existing) Object.assign(existing, coupon);
  else db.coupons.push(coupon);
  writeDb(db, { persistStoreId: coupon.store_id, catalogIntent: true });
}

export function removeCoupon(id: string) {
  const db = readDb();
  const coupon = db.coupons.find((item) => item.id === id);
  db.coupons = db.coupons.filter((item) => item.id !== id);
  writeDb(db, { persistStoreId: coupon?.store_id, catalogIntent: true });
}

export function getStoreCoupons(storeId: string) {
  return readDb().coupons.filter((item) => item.store_id === storeId);
}

export function findCoupon(storeId: string, code: string) {
  const normalized = code.trim().toUpperCase();
  return (
    readDb().coupons.find(
      (item) =>
        item.store_id === storeId && item.active && item.code.toUpperCase() === normalized,
    ) ?? null
  );
}

export function getStoreReviews(storeId: string) {
  return (readDb().reviews ?? [])
    .filter((item) => item.store_id === storeId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function getReviewByOrder(orderId: string) {
  return (readDb().reviews ?? []).find((item) => item.order_id === orderId) ?? null;
}

export function saveReview(input: {
  store_id: string;
  order_id: string | null;
  customer_name: string;
  food_rating: number;
  service_rating: number;
  comment: string;
}) {
  const db = readDb();
  if (input.order_id) {
    const existing = db.reviews.find((item) => item.order_id === input.order_id);
    if (existing) return existing;
  }
  const review: StoreReview = {
    id: uid("rev"),
    store_id: input.store_id,
    order_id: input.order_id,
    customer_name: input.customer_name.trim() || "Cliente",
    food_rating: Math.min(5, Math.max(1, Math.round(input.food_rating))),
    service_rating: Math.min(5, Math.max(1, Math.round(input.service_rating))),
    comment: input.comment.trim(),
    created_at: new Date().toISOString(),
  };
  db.reviews.unshift(review);
  writeDb(db, { persistStoreId: review.store_id, catalogIntent: true });
  return review;
}
