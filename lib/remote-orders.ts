import { createClient } from "@supabase/supabase-js";
import {
  isSupabaseConfigured,
  supabaseServerKey,
  supabaseUrl,
} from "@/lib/supabase/config";
import type { OrderWithDetails } from "@/lib/types";

type GlobalOrders = typeof globalThis & { __pbOrders?: OrderWithDetails[] };

function memoryOrders() {
  const globalStore = globalThis as GlobalOrders;
  if (!globalStore.__pbOrders) globalStore.__pbOrders = [];
  return globalStore.__pbOrders;
}

function supabase() {
  if (!isSupabaseConfigured()) return null;
  return createClient(supabaseUrl(), supabaseServerKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function upsertMemory(order: OrderWithDetails) {
  const list = memoryOrders();
  const index = list.findIndex((item) => item.id === order.id);
  if (index >= 0) list[index] = order;
  else list.unshift(order);
}

function removeMemory(id: string) {
  const list = memoryOrders();
  const index = list.findIndex((item) => item.id === id);
  if (index >= 0) list.splice(index, 1);
}

export async function saveRemoteOrder(order: OrderWithDetails) {
  upsertMemory(order);
  const client = supabase();
  if (!client) return { remote: false };
  const { error } = await client.from("app_orders").upsert({
    id: order.id,
    store_id: order.store_id,
    status: order.status,
    courier_id: order.courier_id,
    data: order,
    created_at: order.created_at,
  });
  return { remote: !error, error: error?.message };
}

export async function listRemoteOrders(storeId?: string) {
  const client = supabase();
  if (client) {
    const query = client.from("app_orders").select("data");
    const { data, error } = storeId ? await query.eq("store_id", storeId) : await query;
    if (!error && data) {
      const orders = data
        .map((row) => row.data as OrderWithDetails)
        .filter(Boolean);
      for (const order of orders) upsertMemory(order);
      return { orders, remote: true };
    }
    return {
      orders: storeId
        ? memoryOrders().filter((order) => order.store_id === storeId)
        : [...memoryOrders()],
      remote: false,
      error: error?.message ?? "Falha ao ler pedidos no Supabase.",
    };
  }
  const orders = storeId
    ? memoryOrders().filter((order) => order.store_id === storeId)
    : [...memoryOrders()];
  return { orders, remote: false, error: "Supabase não configurado neste deploy." };
}

export async function getRemoteOrder(id: string) {
  const client = supabase();
  if (client) {
    const { data } = await client.from("app_orders").select("data").eq("id", id).maybeSingle();
    if (data?.data) {
      const order = data.data as OrderWithDetails;
      upsertMemory(order);
      return order;
    }
  }
  return memoryOrders().find((order) => order.id === id) ?? null;
}

export async function deleteRemoteOrdersByPhone(storeId: string, phone: string) {
  const digits = phone.replace(/\D/g, "");
  const listed = await listRemoteOrders(storeId);
  const match = listed.orders.filter(
    (order) => order.customer_phone.replace(/\D/g, "") === digits,
  );
  const client = supabase();
  for (const order of match) {
    removeMemory(order.id);
    if (client) await client.from("app_orders").delete().eq("id", order.id);
  }
  return match.length;
}
