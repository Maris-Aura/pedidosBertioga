import { NextRequest, NextResponse } from "next/server";
import { canAccessStore } from "@/lib/auth/access";
import { loadStoreMercadoPago, saveStoreMercadoPago } from "@/lib/store-mercadopago";

export async function GET(request: NextRequest) {
  const storeId = request.nextUrl.searchParams.get("storeId") ?? "";
  if (!storeId) return NextResponse.json({ error: "Loja obrigatória." }, { status: 400 });
  if (!(await canAccessStore(request, storeId))) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const creds = await loadStoreMercadoPago(storeId);
  return NextResponse.json({
    connected: Boolean(creds),
    publicKeyHint: creds?.publicKey ? `${creds.publicKey.slice(0, 8)}…` : "",
  });
}

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    storeId?: string;
    publicKey?: string;
    accessToken?: string;
    webhookSecret?: string;
  };
  const storeId = body.storeId?.trim() ?? "";
  if (!storeId) return NextResponse.json({ error: "Loja obrigatória." }, { status: 400 });
  if (!(await canAccessStore(request, storeId))) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const publicKey = body.publicKey?.trim() ?? "";
  const accessToken = body.accessToken?.trim() ?? "";
  const webhookSecret = body.webhookSecret?.trim() ?? "";
  if (!publicKey || !accessToken || !webhookSecret) {
    return NextResponse.json(
      { error: "Preencha Public Key, Access Token e o segredo do webhook." },
      { status: 400 },
    );
  }
  const saved = await saveStoreMercadoPago(storeId, {
    publicKey,
    accessToken,
    webhookSecret,
  });
  return NextResponse.json({ ok: true, remote: saved.remote, error: saved.error ?? null });
}
