import { NextRequest, NextResponse } from "next/server";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { verifyPayload } from "@/lib/auth/passwords";
import {
  findStoreAdmin,
  serializeStoreAdminsCookie,
  storeAdminsCookieOptions,
  updateRemoteStoreAdmin,
} from "@/lib/store-admins";
import { STORE_ADMINS_COOKIE } from "@/lib/auth/cookies";

type ResetToken = {
  email?: string;
  storeId?: string;
  storeSlug?: string;
  exp?: number;
};

export async function POST(request: NextRequest) {
  const limited = rateLimit(clientKey(request, "reset-password"), 8, 15 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json({ error: "Muitas tentativas. Aguarde alguns minutos." }, { status: 429 });
  }

  const body = (await request.json()) as { token?: string; password?: string };
  const password = body.password?.trim() ?? "";
  if (password.length < 6) {
    return NextResponse.json({ error: "A senha precisa ter pelo menos 6 caracteres." }, { status: 400 });
  }

  const payload = await verifyPayload<ResetToken>(body.token);
  if (!payload?.email || !payload.storeId || !payload.exp || payload.exp < Date.now()) {
    return NextResponse.json({ error: "Este link expirou. Peça um novo em Esqueci a senha." }, { status: 400 });
  }

  const cookie = request.cookies.get(STORE_ADMINS_COOKIE)?.value;
  const user = await findStoreAdmin(payload.email, payload.storeId, cookie);
  if (!user) {
    return NextResponse.json({ error: "Este link expirou. Peça um novo em Esqueci a senha." }, { status: 400 });
  }

  const updated = await updateRemoteStoreAdmin(user.id, { password }, cookie);
  if (!updated.ok) {
    return NextResponse.json({ error: updated.error }, { status: 400 });
  }

  const response = NextResponse.json({ ok: true, storeSlug: payload.storeSlug });
  response.cookies.set(
    STORE_ADMINS_COOKIE,
    await serializeStoreAdminsCookie(updated.users),
    storeAdminsCookieOptions(request.nextUrl.host),
  );
  return response;
}
