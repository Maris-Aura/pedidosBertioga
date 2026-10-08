import { NextRequest, NextResponse } from "next/server";
import { canAccessStore } from "@/lib/auth/access";
import { loadStorePicPay, saveStorePicPay } from "@/lib/store-picpay";
import { loadRemoteStore, saveRemoteStore } from "@/lib/remote-store";

export async function GET(request: NextRequest) {
  const storeId = request.nextUrl.searchParams.get("storeId") ?? "";
  if (!storeId) return NextResponse.json({ error: "Loja obrigatória." }, { status: 400 });
  if (!(await canAccessStore(request, storeId))) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const creds = await loadStorePicPay(storeId);
  return NextResponse.json({
    connected: Boolean(creds),
    clientId: creds ? `${creds.clientId.slice(0, 6)}…` : "",
  });
}

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    storeId?: string;
    clientId?: string;
    clientSecret?: string;
    sellerToken?: string;
  };
  const storeId = body.storeId?.trim() ?? "";
  if (!storeId) return NextResponse.json({ error: "Loja obrigatória." }, { status: 400 });
  if (!(await canAccessStore(request, storeId))) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const clientId = body.clientId?.trim() ?? "";
  const clientSecret = body.clientSecret?.trim() ?? "";
  const sellerToken = body.sellerToken?.trim() ?? "";
  if (!clientId || !clientSecret || !sellerToken) {
    return NextResponse.json({ error: "Preencha as 3 credenciais do PicPay." }, { status: 400 });
  }
  const saved = await saveStorePicPay(storeId, { clientId, clientSecret, sellerToken });
  const remote = await loadRemoteStore(storeId);
  if (remote.data?.stores?.[0]) {
    remote.data.stores[0].picpay_api = true;
    await saveRemoteStore(storeId, remote.data);
  }
  return NextResponse.json({ ok: true, remote: saved.remote, error: saved.error ?? null });
}
