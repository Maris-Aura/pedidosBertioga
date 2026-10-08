import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SEED_STORES } from "@/lib/mock-data";
import { loadRemoteStore } from "@/lib/remote-store";
import { SITE_NAME, storeFavicons, storeMenuUrl, storeOgImageUrl, storeShareUrl } from "@/lib/site";

function resolveStoreSlug(slug: string) {
  return slug === "burger" ? "burguer" : slug;
}

function seedStoreIdForSlug(slug: string) {
  const normalized = resolveStoreSlug(slug);
  if (normalized === "acai") return "store-acai";
  if (normalized === "burguer") return "store-burger";
  return null;
}

export async function generateMetadata({
  params,
}: LayoutProps<"/[storeSlug]">): Promise<Metadata> {
  const { storeSlug } = await params;
  const seed = SEED_STORES.find(
    (store) => resolveStoreSlug(store.slug) === resolveStoreSlug(storeSlug),
  );
  let name = seed?.name?.trim() || SITE_NAME;
  const storeId = seedStoreIdForSlug(storeSlug) ?? seed?.id;
  if (storeId) {
    const loaded = await loadRemoteStore(storeId);
    const remoteName = loaded.data?.stores?.[0]?.name?.trim();
    if (remoteName) name = remoteName;
  }
  const title = name;
  const description = `Peça delivery ou retirada da ${name} em Bertioga.`;
  const image = storeOgImageUrl(storeSlug);
  const icons = storeFavicons(storeSlug);
  return {
    title,
    description,
    applicationName: name,
    icons,
    appleWebApp: {
      capable: true,
      title: name,
      statusBarStyle: "black-translucent",
    },
    openGraph: {
      title,
      description,
      url: storeShareUrl(storeSlug),
      siteName: name,
      locale: "pt_BR",
      type: "website",
      images: [{ url: image, width: 512, height: 512, alt: name }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
    alternates: {
      canonical: storeMenuUrl(storeSlug),
    },
  };
}

export default function StoreRootLayout({ children }: { children: ReactNode }) {
  return children;
}
