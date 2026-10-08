import {
  envMpCredentials,
  envMpStoreId,
  type MpCredentials,
} from "@/lib/mercadopago";
import { createClient } from "@supabase/supabase-js";
import {
  isSupabaseConfigured,
  supabaseServerKey,
  supabaseUrl,
} from "@/lib/supabase/config";

type Stored = MpCredentials & { store_id: string };

type GlobalStore = typeof globalThis & { __pbMercadoPago?: Stored[] };

function memory() {
  const globalStore = globalThis as GlobalStore;
  if (!globalStore.__pbMercadoPago) globalStore.__pbMercadoPago = [];
  return globalStore.__pbMercadoPago;
}

function supabase() {
  if (!isSupabaseConfigured()) return null;
  return createClient(supabaseUrl(), supabaseServerKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function fromRow(row: {
  store_id: string;
  public_key: string;
  access_token: string;
  webhook_secret?: string | null;
}): Stored {
  return {
    store_id: row.store_id,
    publicKey: row.public_key,
    accessToken: row.access_token,
    webhookSecret: row.webhook_secret ?? "",
  };
}

export async function saveStoreMercadoPago(storeId: string, creds: MpCredentials) {
  const row: Stored = { store_id: storeId, ...creds };
  const list = memory();
  const index = list.findIndex((item) => item.store_id === storeId);
  if (index >= 0) list[index] = row;
  else list.push(row);

  const client = supabase();
  if (!client) return { remote: false, error: "Supabase não configurado." };
  const { error } = await client.from("store_mercadopago").upsert({
    store_id: storeId,
    public_key: creds.publicKey,
    access_token: creds.accessToken,
    webhook_secret: creds.webhookSecret,
    updated_at: new Date().toISOString(),
  });
  return { remote: !error, error: error?.message };
}

export async function loadStoreMercadoPago(storeId: string): Promise<MpCredentials | null> {
  const client = supabase();
  if (client) {
    const { data } = await client
      .from("store_mercadopago")
      .select("store_id, public_key, access_token, webhook_secret")
      .eq("store_id", storeId)
      .maybeSingle();
    if (data?.public_key && data.access_token) {
      return fromRow(data);
    }
  }
  const local = memory().find((item) => item.store_id === storeId);
  if (local) {
    return {
      publicKey: local.publicKey,
      accessToken: local.accessToken,
      webhookSecret: local.webhookSecret,
    };
  }
  // Chaves da Vercel são só da Fast. A Burguer só liga com o cadastro dela.
  if (storeId === "store-acai" && storeId === envMpStoreId()) {
    return envMpCredentials();
  }
  return null;
}

export async function listStoreMercadoPago() {
  const rows: Stored[] = [];
  const client = supabase();
  if (client) {
    const { data } = await client
      .from("store_mercadopago")
      .select("store_id, public_key, access_token, webhook_secret");
    for (const row of data ?? []) {
      if (row.public_key && row.access_token) rows.push(fromRow(row));
    }
  }
  for (const item of memory()) {
    if (!rows.some((row) => row.store_id === item.store_id)) rows.push(item);
  }
  const env = envMpCredentials();
  const envId = envMpStoreId();
  if (env && envId === "store-acai" && !rows.some((row) => row.store_id === envId)) {
    rows.push({ store_id: envId, ...env });
  }
  return rows;
}

export async function storeHasMercadoPago(storeId: string) {
  return Boolean(await loadStoreMercadoPago(storeId));
}
