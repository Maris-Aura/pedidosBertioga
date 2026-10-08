import { NextRequest, NextResponse } from "next/server";
import { canAccessStore } from "@/lib/auth/access";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { loadRemoteStore, saveRemoteStore } from "@/lib/remote-store";
import {
  applyIfoodMenuToSnapshot,
  extractIfoodMerchantId,
  fetchIfoodCatalogByUrl,
  parseIfoodMenuPayload,
} from "@/lib/ifood-import";

export async function POST(request: NextRequest) {
  const limited = rateLimit(clientKey(request, "import-ifood"), 6, 15 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Muitas importações. Aguarde alguns minutos." },
      { status: 429 },
    );
  }

  const body = (await request.json()) as {
    storeId?: string;
    url?: string;
    menuJson?: unknown;
    replaceMenu?: boolean;
    updateStoreMeta?: boolean;
    dryRun?: boolean;
  };

  const storeId = body.storeId?.trim() || "";
  if (!storeId) {
    return NextResponse.json({ error: "Informe a loja." }, { status: 400 });
  }
  if (!(await canAccessStore(request, storeId))) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const loaded = await loadRemoteStore(storeId);
  if (!loaded.data?.stores?.[0]) {
    return NextResponse.json(
      { error: "Não achei o estado da loja no Supabase. Abra o painel uma vez e tente de novo." },
      { status: 404 },
    );
  }

  let source: "url" | "json" = "json";
  let parsed = null as ReturnType<typeof parseIfoodMenuPayload> | null;
  let blocked = false;
  let fetchError = "";

  if (body.menuJson != null) {
    let payload = body.menuJson;
    if (typeof payload === "string") {
      try {
        payload = JSON.parse(payload);
      } catch {
        return NextResponse.json(
          { error: "O JSON colado não é válido." },
          { status: 400 },
        );
      }
    }
    const merchantId =
      extractIfoodMerchantId(body.url || "") ||
      `manual-${storeId}`;
    parsed = parseIfoodMenuPayload(payload, merchantId);
    source = "json";
  } else if (body.url?.trim()) {
    const fetched = await fetchIfoodCatalogByUrl(body.url.trim());
    blocked = Boolean(fetched.blocked);
    fetchError = fetched.error || "";
    if (fetched.parsed && fetched.parsed.categories.some((c) => c.items.length > 0)) {
      parsed = fetched.parsed;
      source = "url";
    } else if (fetched.parsed && body.menuJson == null) {
      parsed = fetched.parsed;
    }
  } else {
    return NextResponse.json(
      { error: "Envie o link do iFood ou o JSON do cardápio." },
      { status: 400 },
    );
  }

  if (!parsed || !parsed.categories.some((category) => category.items.length > 0)) {
    return NextResponse.json(
      {
        error:
          fetchError ||
          "Não achei produtos no cardápio. Cole o JSON da resposta /menu do iFood.",
        blocked,
        merchantId: parsed?.merchantId || extractIfoodMerchantId(body.url || "") || null,
        merchantName: parsed?.merchantName || null,
        hint:
          "No Chrome: abra o link da loja no iFood → F12 → Network → filtre por menu → clique na resposta → Copy response → cole aqui.",
      },
      { status: 422 },
    );
  }

  const imported = applyIfoodMenuToSnapshot(loaded.data, parsed, {
    replaceMenu: body.replaceMenu !== false,
    updateStoreMeta: body.updateStoreMeta !== false,
  });
  imported.stats.source = source;

  if (body.dryRun) {
    return NextResponse.json({ ok: true, dryRun: true, stats: imported.stats });
  }

  const saved = await saveRemoteStore(storeId, imported.snapshot);
  if (!saved.remote) {
    return NextResponse.json(
      { error: saved.error || "Não gravou no Supabase." },
      { status: 502 },
    );
  }

  return NextResponse.json({
    ok: true,
    stats: imported.stats,
    data: imported.snapshot,
  });
}
