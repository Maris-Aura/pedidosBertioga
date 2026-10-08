import { NextRequest, NextResponse } from "next/server";
import { canAccessStore } from "@/lib/auth/access";
import {
  isSeedLikeCatalog,
  protectComplements,
  protectRicherCatalog,
  restoreCatalogFromOrders,
} from "@/lib/recover-catalog";
import { purgeDemoComplements } from "@/lib/complements";
import { listRemoteOrders } from "@/lib/remote-orders";
import { migrateInlineMediaInSnapshot } from "@/lib/migrate-store-media";
import { stripInlineMedia } from "@/lib/store-media";
import { loadRemoteStore, saveRemoteStore, type StoreSnapshot } from "@/lib/remote-store";
import { loadStoreMercadoPago } from "@/lib/store-mercadopago";

function snapshotWithPurgedDemos(snapshot: StoreSnapshot) {
  const next = structuredClone(snapshot);
  next.complement_groups = next.complement_groups ?? [];
  next.complement_items = next.complement_items ?? [];
  next.product_complement_groups = next.product_complement_groups ?? [];
  const changed = purgeDemoComplements({
    complement_groups: next.complement_groups,
    complement_items: next.complement_items,
    product_complement_groups: next.product_complement_groups,
    product_options: next.product_options,
    option_items: next.option_items,
  });
  return { data: next, changed };
}

async function publicSnapshot(storeId: string, data: StoreSnapshot) {
  const copy = structuredClone(data);
  const mp = await loadStoreMercadoPago(storeId);
  if (!mp) return copy;
  for (const store of copy.stores) store.pix_key = "";
  return copy;
}

async function recoverIfWiped(storeId: string, snapshot: StoreSnapshot) {
  if (!isSeedLikeCatalog(snapshot, storeId)) {
    return { data: snapshot, recovered: false as const, extra_products: [] as string[], extra_couriers: [] as string[] };
  }
  const listed = await listRemoteOrders(storeId);
  const restored = restoreCatalogFromOrders(snapshot, listed.orders, storeId);
  if (restored.addedProducts.length === 0 && restored.addedCouriers.length === 0) {
    return { data: snapshot, recovered: false as const, extra_products: [], extra_couriers: [] };
  }
  await saveRemoteStore(storeId, restored.snapshot);
  return {
    data: restored.snapshot,
    recovered: true as const,
    extra_products: restored.addedProducts,
    extra_couriers: restored.addedCouriers,
  };
}

export async function GET(request: NextRequest) {
  const storeId = request.nextUrl.searchParams.get("storeId") ?? "";
  if (!storeId) return NextResponse.json({ error: "Loja obrigatória." }, { status: 400 });

  const since = request.nextUrl.searchParams.get("since")?.trim() || "";
  const lite = request.nextUrl.searchParams.get("lite") === "1";
  const migrate = request.nextUrl.searchParams.get("migrate") === "1";

  const loaded = await loadRemoteStore(storeId);
  if (!loaded.data) return NextResponse.json({ data: null, remote: loaded.remote, updatedAt: null });

  if (
    since &&
    loaded.updatedAt &&
    !Number.isNaN(Date.parse(since)) &&
    Date.parse(since) >= Date.parse(loaded.updatedAt)
  ) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        "x-store-updated-at": loaded.updatedAt,
        "cache-control": "no-store",
      },
    });
  }

  const purged = snapshotWithPurgedDemos(loaded.data);
  if (purged.changed) {
    await saveRemoteStore(storeId, purged.data);
  }
  let recovered = await recoverIfWiped(storeId, purged.data);
  const staff = await canAccessStore(request, storeId);
  let updatedAt = loaded.updatedAt;
  let migratedImages = 0;

  // Admin/master: na 1ª carga, move Base64 antigo para o Storage.
  if (staff && migrate && !lite) {
    const migrated = await migrateInlineMediaInSnapshot(storeId, recovered.data);
    if (migrated.migrated > 0) {
      const saved = await saveRemoteStore(storeId, migrated.snapshot);
      recovered = { ...recovered, data: migrated.snapshot };
      updatedAt = saved.updatedAt ?? updatedAt;
      migratedImages = migrated.migrated;
    }
  }

  let payload = staff ? recovered.data : await publicSnapshot(storeId, recovered.data);
  if (lite) payload = stripInlineMedia(payload);

  return NextResponse.json({
    data: payload,
    remote: loaded.remote,
    updatedAt,
    lite,
    migratedImages,
    recovered: recovered.recovered,
    extra_products: recovered.extra_products,
    extra_couriers: recovered.extra_couriers,
  });
}

export async function PUT(request: NextRequest) {
  const body = (await request.json()) as {
    storeId?: string;
    data?: StoreSnapshot;
    catalogIntent?: boolean;
  };
  if (!body.storeId || !body.data) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }
  if (!(await canAccessStore(request, body.storeId))) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const existing = await loadRemoteStore(body.storeId);
  let data = body.data;
  if (existing.data) {
    if (body.catalogIntent) {
      data = protectComplements(existing.data, data, body.storeId);
    } else {
      data = protectComplements(existing.data, data, body.storeId);
      data = protectRicherCatalog(existing.data, data, body.storeId);
    }
  }
  data = snapshotWithPurgedDemos(data).data;
  const migrated = await migrateInlineMediaInSnapshot(body.storeId, data);
  data = migrated.snapshot;
  const result = await saveRemoteStore(body.storeId, data);
  return NextResponse.json({
    ok: true,
    remote: result.remote,
    updatedAt: result.updatedAt,
    migratedImages: migrated.migrated,
  });
}
