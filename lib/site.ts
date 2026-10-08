import type { Metadata } from "next";

export const SITE_NAME = "Pedidos Bertioga";
export const SITE_DOMAIN = "pedidosbertioga.com.br";
export const SITE_URL = `https://www.${SITE_DOMAIN}`;

function cleanStoreSlug(storeSlug: string) {
  const slug = storeSlug.replace(/^\/+|\/+$/g, "");
  return slug === "burger" ? "burguer" : slug;
}

/** URL pública do cardápio / delivery da loja (QR Code). */
export function storeMenuUrl(storeSlug: string) {
  return `${SITE_URL}/${cleanStoreSlug(storeSlug)}`;
}

/**
 * Link para colar no WhatsApp. O parâmetro é proposital: o app guarda a
 * prévia antiga do endereço sem ele (com os dois nomes de loja juntos).
 */
export function storeShareUrl(storeSlug: string) {
  return `${storeMenuUrl(storeSlug)}?s=loja`;
}

export function storeOgImageUrl(storeSlug: string) {
  const slug = cleanStoreSlug(storeSlug);
  if (slug === "acai") return `${SITE_URL}/stores/acai.png`;
  return `${SITE_URL}/icon-512.png`;
}

export function storeFavicons(storeSlug: string): NonNullable<Metadata["icons"]> {
  const slug = cleanStoreSlug(storeSlug);
  if (slug === "acai") {
    return {
      icon: [
        { url: "/stores/acai-mark.svg?v=3", type: "image/svg+xml" },
        { url: "/stores/acai-32.png?v=3", sizes: "32x32", type: "image/png" },
        { url: "/stores/acai-192.png?v=3", sizes: "192x192", type: "image/png" },
        { url: "/stores/acai.png?v=3", sizes: "512x512", type: "image/png" },
      ],
      apple: [{ url: "/stores/acai-192.png?v=3", sizes: "192x192", type: "image/png" }],
      shortcut: "/stores/acai-32.png?v=3",
    };
  }
  return {
    icon: [
      { url: "/stores/burguer.svg", type: "image/svg+xml" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: "/stores/burguer.svg",
  };
}
