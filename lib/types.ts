export type OrderStatus =
  | "pending"
  | "preparing"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export const ORDER_STATUSES: OrderStatus[] = [
  "pending",
  "preparing",
  "out_for_delivery",
  "delivered",
  "cancelled",
];

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === "string" && ORDER_STATUSES.includes(value as OrderStatus);
}

export type OrderType = "delivery" | "pickup";
export type PaymentMethod = "pix" | "card_online" | "card" | "cash" | "picpay";
export type PaymentStatus = "pending" | "paid" | "expired" | "awaiting_delivery";
export type PaymentDetail = "credit" | "debit" | "vr";
export type UserRole = "admin" | "master";

export type Store = {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  primary_color: string;
  pix_key: string;
  picpay_user?: string;
  picpay_api?: boolean;
  hours: string;
  weekly_hours?: WeeklyHours;
  accepting_orders: boolean;
  force_open?: boolean;
  active: boolean;
  created_at: string;
  whatsapp?: string;
  extra_sunday_fee?: number;
  extra_night_fee?: number;
  night_starts_at?: string;
  paused_high_demand?: boolean;
  auto_accept_orders?: boolean;
  /** Imprimir comanda ao aceitar (manual ou automático). Default: false. */
  auto_print_orders?: boolean;
  /** @deprecated use auto_print_orders */
  auto_print_on_accept?: boolean;
  cnpj?: string;
  prep_minutes?: number;
  cover_url?: string;
  cover_position?: number;
  kitchen_sound?: KitchenSound;
  kitchen_beeps?: KitchenBeeps;
  kitchen_volume?: number;
  kitchen_background_sound?: boolean;
  /** Largura do papel térmico. Default: 80mm */
  printer_paper_width?: "80mm" | "58mm";
  /** @deprecated use printer_paper_width */
  print_width?: "80mm" | "58mm";
  /** Vias da comanda. Default: 1 */
  printer_copies?: number;
  /** @deprecated use printer_copies */
  print_copies?: number;
  print_delay_ms?: number;
  kitchen_night?: boolean;
  kitchen_large_font?: boolean;
  kitchen_tv?: boolean;
  menu_layout?: MenuLayout;
  loyalty?: LoyaltySettings;
};

export type LoyaltyTier = "silver" | "gold" | "diamond";

export type LoyaltyDiscount = {
  type: "percent" | "fixed";
  value: number;
  active: boolean;
  min_orders: number;
};

export type LoyaltySettings = {
  enabled: boolean;
} & Record<LoyaltyTier, LoyaltyDiscount>;

export type KitchenSound = "sirene" | "urgente" | "campainha" | "classico";
export type KitchenBeeps = 1 | 2 | 3;
export type MenuLayout = "list" | "grid";
export type WeekdayId = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";
export type DaySchedule = {
  closed: boolean;
  open: string;
  close: string;
};
export type WeeklyHours = Record<WeekdayId, DaySchedule>;

export type StoreUser = {
  id: string;
  user_id: string;
  store_id: string | null;
  role: UserRole;
  email: string;
  password?: string;
};

export type Category = {
  id: string;
  store_id: string;
  name: string;
  order: number;
  active: boolean;
};

export type Product = {
  id: string;
  store_id: string;
  category_id: string;
  name: string;
  description: string;
  price: number;
  /** % de desconto no item principal (0–100). */
  discount_percent?: number;
  /** Valor em R$ de desconto no item principal. Soma com a %. */
  discount_amount?: number;
  image_url: string | null;
  active: boolean;
  sold_out?: boolean;
  track_stock?: boolean;
  stock_qty?: number | null;
};

export type ProductOption = {
  id: string;
  store_id: string;
  product_id: string;
  title: string;
  min_choices: number;
  max_choices: number;
};

export type OptionItem = {
  id: string;
  option_id: string;
  name: string;
  price: number;
  sold_out?: boolean;
  description?: string;
};

/** Grupo global de complementos (reutilizável em vários produtos). */
export type ComplementGroup = {
  id: string;
  store_id: string;
  name: string;
  min_quantity: number;
  max_quantity: number;
  is_required: boolean;
  created_at: string;
};

export type ComplementItem = {
  id: string;
  group_id: string;
  name: string;
  price: number;
  description: string;
  is_available: boolean;
};

export type ProductComplementGroup = {
  product_id: string;
  group_id: string;
  /** Se definido, vale só para este produto (senão usa o min do grupo). */
  min_quantity?: number;
  /** Se definido, vale só para este produto (senão usa o max do grupo). */
  max_quantity?: number;
};

export type ComplementGroupWithItems = ComplementGroup & {
  items: ComplementItem[];
};

export type Neighborhood = {
  id: string;
  store_id: string;
  name: string;
  delivery_fee: number;
  /** Minutos médios de entrega até o bairro. Default: 20. */
  delivery_minutes?: number;
};

export type Courier = {
  id: string;
  store_id: string;
  name: string;
  phone: string;
  active: boolean;
};

export type SelectedOption = {
  optionTitle: string;
  name: string;
  price: number;
};

export type Order = {
  id: string;
  store_id: string;
  customer_name: string;
  customer_phone: string;
  order_type: OrderType;
  address: string | null;
  neighborhood_id: string | null;
  payment_method: PaymentMethod;
  change_for: number | null;
  status: OrderStatus;
  total_amount: number;
  courier_id: string | null;
  notes: string | null;
  created_at: string;
  cancel_reason?: string | null;
  cancelled_at?: string | null;
  coupon_code?: string | null;
  discount?: number;
  display_number?: number;
  payment_status?: PaymentStatus;
  customer_document?: string | null;
  picpay_reference?: string | null;
  picpay_payment_url?: string | null;
  picpay_qr?: string | null;
  mp_payment_id?: string | null;
  mp_qr_code?: string | null;
  mp_qr_base64?: string | null;
  mp_ticket_url?: string | null;
  payment_detail?: PaymentDetail | null;
  customer_email?: string | null;
  /** ISO do horário escolhido pelo cliente (pedido agendado). */
  scheduled_for?: string | null;
};

export type OrderItem = {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  observation: string | null;
  options_selected_json: SelectedOption[];
};

export type OrderWithDetails = Order & {
  items: OrderItem[];
  neighborhood: Neighborhood | null;
  courier: Courier | null;
};

export type CatalogProduct = Product & {
  options: (ProductOption & { items: OptionItem[] })[];
};

export type StoreCatalog = {
  store: Store;
  categories: Category[];
  products: CatalogProduct[];
  neighborhoods: Neighborhood[];
  couriers: Courier[];
  coupons: Coupon[];
};

export type CartItem = {
  id: string;
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  observation: string;
  optionsSelected: SelectedOption[];
};

export type StoreReview = {
  id: string;
  store_id: string;
  order_id: string | null;
  customer_name: string;
  food_rating: number;
  service_rating: number;
  comment: string;
  created_at: string;
};

export type Coupon = {
  id: string;
  store_id: string;
  code: string;
  type: "percent" | "fixed";
  value: number;
  first_order_only: boolean;
  active: boolean;
};

export type CheckoutPayload = {
  storeId: string;
  customerName: string;
  customerPhone: string;
  orderType: OrderType;
  address: string | null;
  neighborhoodId: string | null;
  paymentMethod: PaymentMethod;
  changeFor: number | null;
  notes: string | null;
  items: CartItem[];
  totalAmount: number;
  couponCode?: string | null;
  discount?: number;
  customerDocument?: string | null;
  customerEmail?: string | null;
  paymentDetail?: PaymentDetail | null;
  scheduled_for?: string | null;
};

export type SessionUser = {
  email: string;
  role: UserRole;
  storeId: string | null;
};
