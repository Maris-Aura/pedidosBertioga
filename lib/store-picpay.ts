import { createClient } from "@supabase/supabase-js";
import {
  isSupabaseConfigured,
  supabaseServerKey,
  supabaseUrl,
} from "@/lib/supabase/config";
import type { PicPayCredentials } from "@/lib/picpay-api";

type Stored = PicPayCredentials & { store_id: string };

type GlobalStore = typeof globalThis & { __pbPicpay?: Stored[] };

function memory() {
  const globalStore = globalThis as GlobalStore;
  if (!globalStore.__pbPicpay) globalStore.__pbPicpay = [];
  return globalStore.__pbPicpay;
}

function supabase() {
  if (!isSupabaseConfigured()) return null;
  return createClient(supabaseUrl(), supabaseServerKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function envCredentials(): PicPayCredentials | null {
  const clientId = process.env.PICPAY_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.PICPAY_CLIENT_SECRET?.trim() ?? "";
  const sellerToken = process.env.PICPAY_SELLER_TOKEN?.trim() ?? "";
  if (!clientId || !clientSecret || !sellerToken) return null;
  return { clientId, clientSecret, sellerToken };
}

export async function saveStorePicPay(storeId: string, creds: PicPayCredentials) {
  const row: Stored = { store_id: storeId, ...creds };
  const list = memory();
  const index = list.findIndex((item) => item.store_id === storeId);
  if (index >= 0) list[index] = row;
  else list.push(row);

  const client = supabase();
  if (!client) return { remote: false, error: "Supabase não configurado." };
  const { error } = await client.from("store_picpay").upsert({
    store_id: storeId,
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    seller_token: creds.sellerToken,
    updated_at: new Date().toISOString(),
  });
  return { remote: !error, error: error?.message };
}

export async function loadStorePicPay(storeId: string): Promise<PicPayCredentials | null> {
  const client = supabase();
  if (client) {
    const { data } = await client
      .from("store_picpay")
      .select("client_id, client_secret, seller_token")
      .eq("store_id", storeId)
      .maybeSingle();
    if (data?.client_id && data.client_secret && data.seller_token) {
      return {
        clientId: data.client_id,
        clientSecret: data.client_secret,
        sellerToken: data.seller_token,
      };
    }
  }
  const local = memory().find((item) => item.store_id === storeId);
  if (local) {
    return {
      clientId: local.clientId,
      clientSecret: local.clientSecret,
      sellerToken: local.sellerToken,
    };
  }
  return envCredentials();
}

export async function storeHasPicPayApi(storeId: string) {
  return Boolean(await loadStorePicPay(storeId));
}

export async function findStoreIdBySellerToken(token: string) {
  const client = supabase();
  if (client) {
    const { data } = await client
      .from("store_picpay")
      .select("store_id")
      .eq("seller_token", token)
      .maybeSingle();
    if (data?.store_id) return data.store_id as string;
  }
  const local = memory().find((item) => item.sellerToken === token);
  if (local) return local.store_id;
  const env = envCredentials();
  if (env && env.sellerToken === token) return "";
  return null;
}
