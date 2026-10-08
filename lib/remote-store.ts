import { createClient } from "@supabase/supabase-js";
import {
  isSupabaseConfigured,
  supabaseServerKey,
  supabaseUrl,
} from "@/lib/supabase/config";
import type {
  Category,
  ComplementGroup,
  ComplementItem,
  Coupon,
  Courier,
  Neighborhood,
  OptionItem,
  Product,
  ProductComplementGroup,
  ProductOption,
  Store,
  StoreReview,
} from "@/lib/types";

export type StoreSnapshot = {
  stores: Store[];
  categories: Category[];
  products: Product[];
  product_options: ProductOption[];
  option_items: OptionItem[];
  complement_groups?: ComplementGroup[];
  complement_items?: ComplementItem[];
  product_complement_groups?: ProductComplementGroup[];
  neighborhoods: Neighborhood[];
  couriers: Courier[];
  coupons: Coupon[];
  reviews?: StoreReview[];
};

function supabase() {
  if (!isSupabaseConfigured()) return null;
  return createClient(supabaseUrl(), supabaseServerKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function saveRemoteStore(storeId: string, data: StoreSnapshot) {
  const client = supabase();
  if (!client) return { remote: false, updatedAt: null as string | null };
  const updatedAt = new Date().toISOString();
  const { error } = await client.from("app_store_state").upsert({
    store_id: storeId,
    data,
    updated_at: updatedAt,
  });
  return { remote: !error, error: error?.message, updatedAt: error ? null : updatedAt };
}

export async function loadRemoteStore(storeId: string) {
  const client = supabase();
  if (!client) {
    return {
      data: null as StoreSnapshot | null,
      remote: false,
      updatedAt: null as string | null,
    };
  }
  const { data, error } = await client
    .from("app_store_state")
    .select("data, updated_at")
    .eq("store_id", storeId)
    .maybeSingle();
  if (error || !data?.data) {
    return {
      data: null,
      remote: !error,
      error: error?.message,
      updatedAt: null as string | null,
    };
  }
  return {
    data: data.data as StoreSnapshot,
    remote: true,
    updatedAt: (data.updated_at as string | null) ?? null,
  };
}
