import {
  countInlineMedia,
  isDataUrl,
  parseDataUrl,
} from "@/lib/store-media";
import type { StoreSnapshot } from "@/lib/remote-store";
import { uploadStoreMedia } from "@/lib/supabase/storage";

const MAX_BYTES = 3_500_000;
const MAX_PER_RUN = 24;

export async function migrateInlineMediaInSnapshot(
  storeId: string,
  snapshot: StoreSnapshot,
): Promise<{ snapshot: StoreSnapshot; migrated: number }> {
  if (countInlineMedia(snapshot) === 0) {
    return { snapshot, migrated: 0 };
  }

  const next = structuredClone(snapshot);
  let migrated = 0;

  async function replace(
    value: string | null | undefined,
    kind: "logo" | "cover" | "product",
  ) {
    if (!isDataUrl(value) || migrated >= MAX_PER_RUN) return value ?? null;
    const parsed = parseDataUrl(value);
    if (!parsed || parsed.bytes.length > MAX_BYTES) return value;
    const uploaded = await uploadStoreMedia({
      storeId,
      bytes: parsed.bytes,
      contentType: parsed.contentType.startsWith("image/")
        ? parsed.contentType
        : "image/jpeg",
      kind,
    });
    if (!uploaded.url) return value;
    migrated += 1;
    return uploaded.url;
  }

  for (const store of next.stores) {
    store.logo_url = await replace(store.logo_url, "logo");
    if (store.cover_url) {
      const cover = await replace(store.cover_url, "cover");
      store.cover_url = cover ?? undefined;
    }
  }
  for (const product of next.products) {
    product.image_url = await replace(product.image_url, "product");
  }

  return { snapshot: next, migrated };
}
