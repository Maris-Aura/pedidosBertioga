import type { StoreSnapshot } from "@/lib/remote-store";

export function isDataUrl(value: string | null | undefined): value is string {
  return Boolean(value && value.startsWith("data:image/"));
}

export function isHttpUrl(value: string | null | undefined): value is string {
  return Boolean(value && /^https?:\/\//i.test(value));
}

/** Tira Base64 do snapshot (mantém links http). Usado no polling leve. */
export function stripInlineMedia(snapshot: StoreSnapshot): StoreSnapshot {
  const next = structuredClone(snapshot);
  for (const store of next.stores) {
    if (isDataUrl(store.logo_url)) store.logo_url = null;
    if (isDataUrl(store.cover_url)) store.cover_url = undefined;
  }
  for (const product of next.products) {
    if (isDataUrl(product.image_url)) product.image_url = null;
  }
  return next;
}

export function countInlineMedia(snapshot: StoreSnapshot) {
  let count = 0;
  for (const store of snapshot.stores) {
    if (isDataUrl(store.logo_url)) count += 1;
    if (isDataUrl(store.cover_url)) count += 1;
  }
  for (const product of snapshot.products) {
    if (isDataUrl(product.image_url)) count += 1;
  }
  return count;
}

export function parseDataUrl(dataUrl: string): { contentType: string; bytes: Buffer } | null {
  const comma = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || comma < 0) return null;
  const meta = dataUrl.slice(5, comma);
  const payload = dataUrl.slice(comma + 1);
  const [contentType, encoding] = meta.split(";");
  if (!contentType?.startsWith("image/") || encoding !== "base64" || !payload) return null;
  try {
    return {
      contentType,
      bytes: Buffer.from(payload, "base64"),
    };
  } catch {
    return null;
  }
}

/** Preferir URL remota http; se o remoto veio “limpo” (null), não apagar foto local. */
export function preferMediaUrl(
  localUrl: string | null | undefined,
  remoteUrl: string | null | undefined,
) {
  if (isHttpUrl(remoteUrl)) return remoteUrl;
  if (isDataUrl(remoteUrl)) return remoteUrl;
  if (remoteUrl == null && (isHttpUrl(localUrl) || isDataUrl(localUrl))) return localUrl ?? null;
  return remoteUrl ?? localUrl ?? null;
}
