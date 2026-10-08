"use client";

import { useLayoutEffect } from "react";

export function AdminManifestLink({ storeSlug }: { storeSlug: string }) {
  useLayoutEffect(() => {
    const href = `/${storeSlug}/admin/app.webmanifest`;
    document.querySelectorAll('link[rel="manifest"]').forEach((node) => node.remove());
    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = href;
    document.head.appendChild(link);
  }, [storeSlug]);
  return null;
}
