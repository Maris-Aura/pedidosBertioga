import type { Metadata } from "next";
import type { ReactNode } from "react";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ storeSlug: string }>;
}): Promise<Metadata> {
  const { storeSlug } = await params;
  return {
    applicationName: "Cozinha",
    manifest: `/${storeSlug}/admin/app.webmanifest`,
    appleWebApp: {
      capable: true,
      title: "Cozinha",
      statusBarStyle: "black-translucent",
    },
    icons: {
      icon: [
        { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
        { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
      apple: "/icon-192.png",
    },
  };
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
