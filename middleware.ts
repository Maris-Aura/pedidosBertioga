import { NextResponse, type NextRequest } from "next/server";
import { updateSupabaseSession } from "@/lib/supabase/middleware";
import { masterCookieName, verifyMasterSession } from "@/lib/auth/master";
import { getStoreSession } from "@/lib/auth/access";

function isProtectedAdmin(pathname: string) {
  return (
    /^\/[^/]+\/admin(?:\/.*)?$/.test(pathname) &&
    !pathname.includes("/admin/login") &&
    !pathname.includes("/admin/redefinir-senha") &&
    !pathname.includes(".webmanifest")
  );
}

function isProtectedMaster(pathname: string) {
  return pathname.startsWith("/master") && pathname !== "/master/login";
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const response = await updateSupabaseSession(request);

  if (!isProtectedAdmin(pathname) && !isProtectedMaster(pathname)) {
    return response;
  }

  const masterSession = await verifyMasterSession(
    request.cookies.get(masterCookieName())?.value,
  );

  if (isProtectedMaster(pathname)) {
    if (!masterSession) {
      return NextResponse.redirect(new URL("/master/login", request.url));
    }
    return response;
  }

  if (isProtectedAdmin(pathname)) {
    if (masterSession) return response;
    const session = await getStoreSession(request);
    if (session?.role !== "admin") {
      const storeSlug = pathname.split("/")[1];
      return NextResponse.redirect(new URL(`/${storeSlug}/admin/login`, request.url));
    }
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
