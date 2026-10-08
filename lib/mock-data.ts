import type {
  Category,
  ComplementGroup,
  ComplementItem,
  Courier,
  Neighborhood,
  OptionItem,
  Product,
  ProductComplementGroup,
  ProductOption,
  Store,
  StoreUser,
} from "./types";

const now = "2026-08-28T12:00:00.000Z";

export const SEED_STORES: Store[] = [
  {
    id: "store-acai",
    name: "Fast Cuscuz e Açaí",
    slug: "acai",
    logo_url: "/stores/acai.png",
    primary_color: "#f59e0b",
    pix_key: "13.123.456/0001-99",
    hours: "11:00–22:00",
    accepting_orders: true,
    active: true,
    created_at: now,
    prep_minutes: 25,
  },
  {
    id: "store-burger",
    name: "Carioca Burguers",
    slug: "burguer",
    logo_url: "/stores/burguer.svg",
    primary_color: "#dc2626",
    pix_key: "11987654321",
    hours: "18:00–23:30",
    accepting_orders: true,
    active: true,
    created_at: now,
    prep_minutes: 25,
  },
];

export const SEED_USERS: StoreUser[] = [
  {
    id: "user-master",
    user_id: "user-master",
    store_id: null,
    role: "master",
    email: "mariapaularibeiro105@gmail.com",
  },
  {
    id: "user-acai",
    user_id: "user-acai",
    store_id: "store-acai",
    role: "admin",
    email: "acai@loja.com",
  },
  {
    id: "user-burger",
    user_id: "user-burger",
    store_id: "store-burger",
    role: "admin",
    email: "burguer@loja.com",
  },
];

export const SEED_CATEGORIES: Category[] = [
  { id: "cat-acai", store_id: "store-acai", name: "Açaí no Copo", order: 1, active: true },
  { id: "cat-cuscuz", store_id: "store-acai", name: "Cuscuz Recheado", order: 2, active: true },
  { id: "cat-burger", store_id: "store-burger", name: "Hambúrgueres", order: 1, active: true },
  { id: "cat-sides", store_id: "store-burger", name: "Acompanhamentos", order: 2, active: true },
];

export const SEED_PRODUCTS: Product[] = [
  {
    id: "prod-acai-500",
    store_id: "store-acai",
    category_id: "cat-acai",
    name: "Açaí Tradicional 500ml",
    description: "Escolha até 3 complementos grátis e adicionais.",
    price: 18,
    image_url:
      "https://images.unsplash.com/photo-1505252585461-04db1eb84625?auto=format&fit=crop&w=640&q=80",
    active: true,
  },
  {
    id: "prod-cuscuz",
    store_id: "store-acai",
    category_id: "cat-cuscuz",
    name: "Cuscuz com Carne Seca e Queijo",
    description: "Massa fofinha temperada na manteiga de garrafa.",
    price: 22,
    image_url:
      "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=640&q=80",
    active: true,
  },
  {
    id: "prod-smash",
    store_id: "store-burger",
    category_id: "cat-burger",
    name: "Smash Burger Duplo",
    description: "Dois smash 80g, queijo cheddar e molho da casa.",
    price: 28,
    image_url:
      "https://images.unsplash.com/photo-1568901345627-8ff6654a8cdc?auto=format&fit=crop&w=640&q=80",
    active: true,
  },
  {
    id: "prod-fries",
    store_id: "store-burger",
    category_id: "cat-sides",
    name: "Batata Frita",
    description: "Porção crocante para 1 pessoa.",
    price: 12,
    image_url:
      "https://images.unsplash.com/photo-1573080496120-ff74b206e2a4?auto=format&fit=crop&w=640&q=80",
    active: true,
  },
];

/** Sem opções/complementos de demonstração — a loja cadastra os próprios. */
export const SEED_OPTIONS: ProductOption[] = [];
export const SEED_OPTION_ITEMS: OptionItem[] = [];
export const SEED_COMPLEMENT_GROUPS: ComplementGroup[] = [];
export const SEED_COMPLEMENT_ITEMS: ComplementItem[] = [];
export const SEED_PRODUCT_COMPLEMENT_GROUPS: ProductComplementGroup[] = [];

export const SEED_NEIGHBORHOODS: Neighborhood[] = [
  { id: "nb-centro", store_id: "store-acai", name: "Centro", delivery_fee: 5, delivery_minutes: 20 },
  { id: "nb-albatroz", store_id: "store-acai", name: "Jardim Albatroz", delivery_fee: 8, delivery_minutes: 25 },
  { id: "nb-riviera", store_id: "store-acai", name: "Riviera", delivery_fee: 12, delivery_minutes: 35 },
  { id: "nb-centro-b", store_id: "store-burger", name: "Centro", delivery_fee: 6, delivery_minutes: 20 },
  { id: "nb-indaia", store_id: "store-burger", name: "Indaiá", delivery_fee: 9, delivery_minutes: 30 },
];

export const SEED_COURIERS: Courier[] = [
  { id: "cr-joao", store_id: "store-acai", name: "João Silva", phone: "13988881111", active: true },
  { id: "cr-carlos", store_id: "store-acai", name: "Carlos Souza", phone: "13988882222", active: true },
  { id: "cr-ana", store_id: "store-burger", name: "Ana Motoboy", phone: "13977771111", active: true },
];
