import { NextRequest, NextResponse } from "next/server";
import { getStoreSession } from "@/lib/auth/access";
import { masterCookieName, verifyMasterSession } from "@/lib/auth/master";
import { loadRemoteStore } from "@/lib/remote-store";

export async function GET(request: NextRequest) {
  const master = await verifyMasterSession(
    request.cookies.get(masterCookieName())?.value,
  );
  const session = await getStoreSession(request);

  if (!session && !master) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const storeId = session?.storeId ?? null;
  let snapshot = null as Awaited<ReturnType<typeof loadRemoteStore>>["data"];
  let store = null as { id: string; name: string; slug: string } | null;

  if (storeId) {
    const loaded = await loadRemoteStore(storeId);
    snapshot = loaded.data;
    const remote =
      loaded.data?.stores?.find((item) => item.id === storeId) ?? loaded.data?.stores?.[0];
    store = remote
      ? { id: remote.id, name: remote.name, slug: remote.slug }
      : { id: storeId, name: "", slug: "" };
  }

  return NextResponse.json({
    ok: true,
    role: session?.role ?? (master ? "master" : null),
    email: session?.email ?? null,
    storeId,
    store,
    snapshot,
  });
}
