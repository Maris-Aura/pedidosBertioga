import { NextRequest, NextResponse } from "next/server";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { signPayload } from "@/lib/auth/passwords";
import { findStoreAdmin } from "@/lib/store-admins";
import { appOrigin } from "@/lib/app-origin";
import { mailConfigured, sendMail } from "@/lib/mail";
import { STORE_ADMINS_COOKIE } from "@/lib/auth/cookies";
import { getStoreBySlug } from "@/lib/demo-db";

export async function POST(request: NextRequest) {
  const limited = rateLimit(clientKey(request, "forgot-password"), 5, 15 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json({ error: "Muitas tentativas. Aguarde alguns minutos." }, { status: 429 });
  }

  const body = (await request.json()) as {
    email?: string;
    storeSlug?: string;
    storeId?: string;
  };
  const email = body.email?.trim().toLowerCase() ?? "";
  const store = body.storeSlug ? getStoreBySlug(body.storeSlug) : null;
  const storeId = body.storeId || store?.id || "";
  const storeSlug = store?.slug || body.storeSlug || "";
  const storeName = store?.name || "a loja";

  if (!email.includes("@") || !storeId || !storeSlug) {
    return NextResponse.json({ ok: true });
  }

  const user = await findStoreAdmin(
    email,
    storeId,
    request.cookies.get(STORE_ADMINS_COOKIE)?.value,
  );
  if (!user) {
    return NextResponse.json({ ok: true });
  }

  if (!mailConfigured()) {
    return NextResponse.json(
      { error: "O envio de e-mail ainda não está ligado. Peça a senha para quem cadastrou o painel." },
      { status: 503 },
    );
  }

  const token = await signPayload({
    email: user.email,
    storeId: user.store_id,
    storeSlug,
    exp: Date.now() + 30 * 60 * 1000,
  });
  const link = `${appOrigin(request)}/${storeSlug}/admin/redefinir-senha?token=${encodeURIComponent(token)}`;

  try {
    await sendMail({
      to: user.email,
      subject: `Redefinir senha · ${storeName}`,
      text: `Para criar uma senha nova do painel ${storeName}, abra este link em até 30 minutos:\n\n${link}\n\nSe você não pediu isso, ignore este e-mail.`,
      html: `<p>Para criar uma senha nova do painel <strong>${storeName}</strong>, abra o link abaixo em até 30 minutos:</p><p><a href="${link}">Redefinir senha</a></p><p>Se você não pediu isso, ignore este e-mail.</p>`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não deu para enviar o e-mail.";
    return NextResponse.json({ error: message }, { status: 502 });
  }

  return NextResponse.json({ ok: true });
}
