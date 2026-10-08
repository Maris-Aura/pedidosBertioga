/**
 * Importa cardápio do iFood para o app_store_state.
 *
 * Uso:
 *   npm run import:ifood -- --store store-acai --url "https://www.ifood.com.br/delivery/..."
 *   npm run import:ifood -- --store store-burger --url "https://www.ifood.com.br/delivery/..."
 *   npm run import:ifood -- --store store-burger --file menu-carioca.json
 *   npm run import:ifood -- --store store-acai --file menu.json --dry-run
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  applyIfoodMenuToSnapshot,
  extractIfoodMerchantId,
  fetchIfoodCatalogByUrl,
  parseIfoodMenuPayload,
} from "../lib/ifood-import";
import { loadRemoteStore, saveRemoteStore } from "../lib/remote-store";
import { IFOOD_STORE_LINKS } from "../lib/ifood-stores";

function loadEnvLocal() {
  const path = resolve(process.cwd(), ".env.local");
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx < 0) continue;
    const key = trimmed.slice(0, idx).trim();
    let value = trimmed.slice(idx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

function arg(name: string) {
  const index = process.argv.indexOf(`--${name}`);
  if (index < 0) return "";
  return process.argv[index + 1] || "";
}

async function main() {
  loadEnvLocal();

  const storeId = arg("store") || "store-acai";
  const preset = IFOOD_STORE_LINKS[storeId];
  const url = arg("url") || preset?.url || "";
  const file = arg("file");
  const dryRun = process.argv.includes("--dry-run");

  let parsed;
  let source: "url" | "json" = "url";

  if (file) {
    const raw = JSON.parse(readFileSync(resolve(process.cwd(), file), "utf8"));
    const merchantId = extractIfoodMerchantId(url) || `manual-${storeId}`;
    parsed = parseIfoodMenuPayload(raw, merchantId);
    source = "json";
  } else {
    if (!url) {
      console.error(
        `Falta o link do iFood para ${storeId}. Use --url "..." ou --file menu.json`,
      );
      process.exit(1);
    }
    const fetched = await fetchIfoodCatalogByUrl(url);
    if (!fetched.parsed || !fetched.parsed.categories.some((c) => c.items.length > 0)) {
      console.error(fetched.error || "Cardápio vazio.");
      console.error(
        "Salve o JSON do /menu (Chrome → Network) e rode com --file menu.json",
      );
      process.exit(1);
    }
    parsed = fetched.parsed;
  }

  const loaded = await loadRemoteStore(storeId);
  if (!loaded.data?.stores?.[0]) {
    console.error("Loja não encontrada no app_store_state:", storeId);
    process.exit(1);
  }

  const imported = applyIfoodMenuToSnapshot(loaded.data, parsed, {
    replaceMenu: true,
    updateStoreMeta: Boolean(parsed.merchantName || parsed.logoUrl),
  });
  imported.stats.source = source;

  console.log(JSON.stringify(imported.stats, null, 2));

  if (dryRun) {
    console.log("Dry-run: nada foi gravado.");
    return;
  }

  const saved = await saveRemoteStore(storeId, imported.snapshot);
  if (!saved.remote) {
    console.error("Falha ao gravar no Supabase:", saved.error);
    process.exit(1);
  }

  console.log("Gravado em app_store_state para", storeId);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
