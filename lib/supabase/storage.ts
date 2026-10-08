import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  isSupabaseConfigured,
  supabaseServerKey,
  supabaseUrl,
} from "@/lib/supabase/config";

export const STORE_MEDIA_BUCKET = "store-media";

function storageClient() {
  if (!isSupabaseConfigured()) return null;
  return createClient(supabaseUrl(), supabaseServerKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

let bucketReady: Promise<boolean> | null = null;

async function ensurePublicBucket(client: SupabaseClient) {
  if (!bucketReady) {
    bucketReady = (async () => {
      const listed = await client.storage.listBuckets();
      const exists = listed.data?.some((bucket) => bucket.name === STORE_MEDIA_BUCKET);
      if (!exists) {
        const created = await client.storage.createBucket(STORE_MEDIA_BUCKET, {
          public: true,
          fileSizeLimit: "4MB",
          allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"],
        });
        if (created.error && !/already exists/i.test(created.error.message)) {
          console.error("store-media bucket", created.error.message);
          return false;
        }
      }
      return true;
    })().catch(() => false);
  }
  return bucketReady;
}

function extensionFor(contentType: string) {
  if (contentType.includes("png")) return "png";
  if (contentType.includes("webp")) return "webp";
  if (contentType.includes("gif")) return "gif";
  return "jpg";
}

export async function uploadStoreMedia(params: {
  storeId: string;
  bytes: Buffer | Uint8Array;
  contentType: string;
  kind?: "logo" | "cover" | "product" | "media";
}) {
  const client = storageClient();
  if (!client) return { url: null as string | null, error: "Supabase não configurado." };
  const ready = await ensurePublicBucket(client);
  if (!ready) return { url: null, error: "Bucket de mídia indisponível." };

  const safeStore = params.storeId.replace(/[^a-zA-Z0-9_-]/g, "_") || "store";
  const kind = params.kind || "media";
  const ext = extensionFor(params.contentType);
  const path = `${safeStore}/${kind}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const uploaded = await client.storage.from(STORE_MEDIA_BUCKET).upload(path, params.bytes, {
    contentType: params.contentType,
    upsert: false,
    cacheControl: "31536000",
  });
  if (uploaded.error) {
    return { url: null, error: uploaded.error.message };
  }
  const { data } = client.storage.from(STORE_MEDIA_BUCKET).getPublicUrl(path);
  return { url: data.publicUrl, error: null as string | null };
}
