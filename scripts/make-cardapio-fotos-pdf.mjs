import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const DISH_BASE = "https://static-images.ifood.com.br/image/upload/t_medium/pratos/";
const outDir = path.join(root, "scripts", ".cardapio-assets");
const htmlPath = path.join(root, "cardapio-fast-cuscuz-fotos.html");
const pdfPath = path.join(root, "cardapio-fast-cuscuz-fotos.pdf");

const menu = JSON.parse(
  fs.readFileSync(path.join(root, "scripts/fixtures/ifood-fast-menu.json"), "utf8"),
);

function money(value) {
  return Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function download(url, dest) {
  return new Promise((resolve, reject) => {
    if (fs.existsSync(dest) && fs.statSync(dest).size > 1000) {
      resolve(dest);
      return;
    }
    const file = fs.createWriteStream(dest);
    https
      .get(url, (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          file.close();
          fs.unlinkSync(dest);
          download(res.headers.location, dest).then(resolve).catch(reject);
          return;
        }
        if (res.statusCode !== 200) {
          file.close();
          fs.unlinkSync(dest);
          reject(new Error(`HTTP ${res.statusCode} for ${url}`));
          return;
        }
        res.pipe(file);
        file.on("finish", () => file.close(() => resolve(dest)));
      })
      .on("error", (err) => {
        try {
          fs.unlinkSync(dest);
        } catch {
          /* ignore */
        }
        reject(err);
      });
  });
}

fs.mkdirSync(outDir, { recursive: true });

const cats = menu?.data?.menu || [];
const jobs = [];
for (const [catIndex, cat] of cats.entries()) {
  const items = (cat.itens || []).filter(
    (item) => item.enabled !== false && item.availability !== "UNAVAILABLE",
  );
  for (const [itemIndex, item] of items.entries()) {
    if (!item.logoUrl) continue;
    const ext = path.extname(item.logoUrl).split("?")[0] || ".jpeg";
    const localName = `${catIndex}-${itemIndex}${ext}`;
    const dest = path.join(outDir, localName);
    const url = item.logoUrl.startsWith("http") ? item.logoUrl : `${DISH_BASE}${item.logoUrl}`;
    jobs.push(
      download(url, dest)
        .then(() => {
          item._localImage = dest;
        })
        .catch(() => {
          item._localImage = null;
        }),
    );
  }
}

await Promise.all(jobs);

const sections = cats
  .map((cat) => {
    const items = (cat.itens || []).filter(
      (item) => item.enabled !== false && item.availability !== "UNAVAILABLE",
    );
    if (!items.length) return "";
    const cards = items
      .map((item) => {
        const img = item._localImage
          ? `<img src="file:///${item._localImage.replace(/\\/g, "/")}" alt="" />`
          : `<div class="no-photo">Sem foto</div>`;
        return `<article class="card">
  <div class="photo">${img}</div>
  <div class="body">
    <div class="row">
      <h3>${escapeHtml(item.description)}</h3>
      <span class="price">${money(item.unitMinPrice ?? item.unitPrice)}</span>
    </div>
    ${item.details ? `<p>${escapeHtml(item.details)}</p>` : ""}
  </div>
</article>`;
      })
      .join("");
    return `<section><h2>${escapeHtml(cat.name)}</h2><div class="grid">${cards}</div></section>`;
  })
  .join("");

const today = new Date().toLocaleDateString("pt-BR");
const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8"/>
<title>Cardápio com fotos — Fast Cuscuz e Açaí</title>
<style>
  @page { margin: 10mm; size: A4; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    color: #1c1917;
    font-family: Arial, Helvetica, sans-serif;
    background: #fff;
  }
  header {
    text-align: center;
    margin-bottom: 14px;
    padding-bottom: 10px;
    border-bottom: 3px solid #7f1d1d;
  }
  h1 { margin: 0; font-size: 26px; color: #7f1d1d; }
  .sub { margin: 4px 0 0; font-size: 13px; color: #57534e; }
  .note { margin: 6px 0 0; font-size: 11px; color: #78716c; }
  section { margin: 0 0 16px; page-break-inside: avoid; }
  h2 {
    margin: 0 0 8px;
    font-size: 14px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #7f1d1d;
    border-bottom: 1px solid #e7e5e4;
    padding-bottom: 4px;
  }
  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .card {
    border: 1px solid #e7e5e4;
    border-radius: 10px;
    overflow: hidden;
    page-break-inside: avoid;
    display: flex;
    flex-direction: column;
    min-height: 210px;
  }
  .photo {
    height: 120px;
    background: #f5f5f4;
    overflow: hidden;
  }
  .photo img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .no-photo {
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #a8a29e;
    font-size: 12px;
  }
  .body { padding: 8px 10px 10px; }
  .row {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    align-items: flex-start;
  }
  h3 {
    margin: 0;
    font-size: 12.5px;
    line-height: 1.25;
  }
  .price {
    font-weight: 800;
    font-size: 12.5px;
    white-space: nowrap;
    color: #7f1d1d;
  }
  .body p {
    margin: 5px 0 0;
    font-size: 10.5px;
    color: #57534e;
    line-height: 1.3;
  }
  footer {
    margin-top: 12px;
    padding-top: 8px;
    border-top: 1px solid #e7e5e4;
    text-align: center;
    font-size: 10px;
    color: #78716c;
  }
</style>
</head>
<body>
<header>
  <h1>Fast Cuscuz e Açaí</h1>
  <p class="sub">Cardápio com fotos · Bertioga</p>
  <p class="note">Escolha pelo nome e pela foto. Pedido pelo WhatsApp da loja enquanto o site estiver em manutenção.</p>
</header>
${sections}
<footer>Cardápio provisório gerado em ${today} · Pedidos Bertioga</footer>
</body>
</html>`;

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
  [
    "--headless=new",
    "--disable-gpu",
    "--allow-file-access-from-files",
    `--print-to-pdf=${pdfPath}`,
    "--no-pdf-header-footer",
    fileUrl,
  ],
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
