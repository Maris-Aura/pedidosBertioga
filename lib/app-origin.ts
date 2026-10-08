import type { NextRequest } from "next/server";
import { SITE_URL } from "@/lib/site";

export function appOrigin(request: NextRequest) {
  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  const proto = request.headers.get("x-forwarded-proto") || "https";
  if (host) return `${proto}://${host}`;
  return SITE_URL;
}

export function mpNotificationUrl(request: NextRequest, storeId?: string) {
  const base = `${appOrigin(request)}/api/payments/webhook`;
  if (!storeId) return base;
  return `${base}?storeId=${encodeURIComponent(storeId)}`;
}
