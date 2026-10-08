import { NextRequest, NextResponse } from "next/server";
import { canAccessStore } from "@/lib/auth/access";
import { uploadStoreMedia } from "@/lib/supabase/storage";

export const runtime = "nodejs";

const MAX_BYTES = 4_000_000;

export async function POST(request: NextRequest) {
  const form = await request.formData();
  const storeId = String(form.get("storeId") || "").trim();
  const kindRaw = String(form.get("kind") || "product");
  const kind =
    kindRaw === "logo" || kindRaw === "cover" || kindRaw === "product"
      ? kindRaw
      : "product";
  const file = form.get("file");

  if (!storeId) {
    return NextResponse.json({ error: "Loja obrigatória." }, { status: 400 });
  }
  if (!(await canAccessStore(request, storeId))) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Arquivo obrigatório." }, { status: 400 });
  }
  if (!file.type.startsWith("image/")) {
    return NextResponse.json({ error: "Envie uma imagem." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Foto muito grande (máx. 4 MB)." }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const uploaded = await uploadStoreMedia({
    storeId,
    bytes,
    contentType: file.type || "image/jpeg",
    kind,
  });
  if (!uploaded.url) {
    return NextResponse.json(
      { error: uploaded.error || "Não foi possível enviar a foto." },
      { status: 502 },
    );
  }
  return NextResponse.json({ url: uploaded.url });
}
