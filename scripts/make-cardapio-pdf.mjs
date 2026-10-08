import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const menu = JSON.parse(
  fs.readFileSync(path.join(root, "scripts/fixtures/ifood-fast-menu.json"), "utf8"),
);

const cats = menu?.data?.menu || [];
const money = (value) =>
  Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const escapeHtml = (value) =>
  String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const sections = cats
  .map((cat) => {
    const items = (cat.itens || []).filter(
      (item) => item.enabled !== false && item.availability !== "UNAVAILABLE",
    );
    if (!items.length) return "";
    const rows = items
      .map((item) => {
        const name = escapeHtml(item.description);
        const details = escapeHtml(item.details);
        const price = money(item.unitMinPrice ?? item.unitPrice);
        return `<div class="item"><div class="row"><span class="name">${name}</span><span class="price">${price}</span></div>${
          details ? `<p class="desc">${details}</p>` : ""
        }</div>`;
      })
      .join("");
    return `<section><h2>${escapeHtml(cat.name)}</h2>${rows}</section>`;
  })
  .join("");

const today = new Date().toLocaleDateString("pt-BR");
const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8"/>
<title>Cardápio — Fast Cuscuz e Açaí</title>
<style>
  @page { margin: 14mm; size: A4; }
  * { box-sizing: border-box; }
  body { font-family: Georgia, "Times New Roman", serif; color: #1a1a1a; margin: 0; line-height: 1.35; }
  header { text-align: center; border-bottom: 2px solid #111; padding-bottom: 12px; margin-bottom: 18px; }
  h1 { margin: 0; font-size: 28px; letter-spacing: 0.02em; }
  .sub { margin: 6px 0 0; font-size: 13px; color: #444; font-family: Arial, sans-serif; }
  .note { margin-top: 8px; font-size: 12px; color: #555; font-family: Arial, sans-serif; }
  section { margin: 0 0 16px; break-inside: avoid; }
  h2 { font-size: 16px; text-transform: uppercase; letter-spacing: 0.06em; margin: 0 0 8px; border-bottom: 1px solid #ccc; padding-bottom: 4px; }
  .item { margin: 0 0 8px; }
  .row { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; }
  .name { font-weight: 700; font-size: 13.5px; }
  .price { font-family: Arial, sans-serif; font-weight: 700; font-size: 13px; white-space: nowrap; }
  .desc { margin: 2px 0 0; font-size: 11.5px; color: #444; font-family: Arial, sans-serif; }
  footer { margin-top: 18px; padding-top: 10px; border-top: 1px solid #ccc; font-size: 11px; color: #666; text-align: center; font-family: Arial, sans-serif; }
</style>
</head>
<body>
<header>
  <h1>Fast Cuscuz e Açaí</h1>
  <p class="sub">Cardápio · Bertioga</p>
  <p class="note">Valores sujeitos a alteração. Pedido pelo WhatsApp da loja enquanto o site estiver em manutenção.</p>
</header>
${sections}
<footer>Cardápio provisório gerado em ${today} · Pedidos Bertioga</footer>
</body>
</html>`;

const htmlPath = path.join(root, "cardapio-fast-cuscuz.html");
const pdfPath = path.join(root, "cardapio-fast-cuscuz.pdf");
fs.writeFileSync(htmlPath, html, "utf8");

const browsers = [
  process.env.LOCALAPPDATA &&
    path.join(process.env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe"),
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  process.env.PROGRAMFILES &&
    path.join(process.env.PROGRAMFILES, "Microsoft", "Edge", "Application", "msedge.exe"),
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);

const browser = browsers.find((candidate) => fs.existsSync(candidate));
if (!browser) {
  console.log(`HTML_OK ${htmlPath}`);
  console.error("BROWSER_NOT_FOUND");
  process.exit(2);
}

const fileUrl = `file:///${htmlPath.replace(/\\/g, "/")}`;
const result = spawnSync(
  browser,
  [`--headless=new`, `--disable-gpu`, `--print-to-pdf=${pdfPath}`, fileUrl],
  { encoding: "utf8" },
);

if (result.status !== 0 || !fs.existsSync(pdfPath)) {
  console.error(result.stdout || "");
  console.error(result.stderr || "");
  console.log(`HTML_OK ${htmlPath}`);
  process.exit(1);
}

console.log(`PDF_OK ${pdfPath}`);
console.log(`HTML_OK ${htmlPath}`);
