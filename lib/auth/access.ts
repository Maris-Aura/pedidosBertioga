import { NextRequest } from "next/server";
import { masterCookieName, verifyMasterSession } from "@/lib/auth/master";
import { STORE_SESSION_COOKIE } from "@/lib/auth/cookies";
import { verifyPayload } from "@/lib/auth/passwords";

export type StoreAdminSession = {
  email: string;
  role: "admin";
  storeId: string;
};

export async function getStoreSession(request: NextRequest) {
  return verifyPayload<StoreAdminSession>(request.cookies.get(STORE_SESSION_COOKIE)?.value);
}

export async function getMasterOrStore(request: NextRequest) {
  const master = await verifyMasterSession(request.cookies.get(masterCookieName())?.value);
  if (master) return { role: "master" as const, storeId: null as string | null };
  const store = await getStoreSession(request);
  if (store?.role === "admin" && store.storeId) {
    return { role: "admin" as const, storeId: store.storeId };
  }
  return null;
}

export async function canAccessStore(request: NextRequest, storeId: string) {
  const session = await getMasterOrStore(request);
  if (!session) return false;
  if (session.role === "master") return true;
  return session.storeId === storeId;
}
