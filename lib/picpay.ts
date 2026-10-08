export function picpayUsername(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const fromUrl = trimmed.match(
    /(?:picpay\.me|app\.picpay\.com\/user)\/([^/?#]+)/i,
  );
  const raw = fromUrl?.[1] ?? trimmed.replace(/^@/, "");
  return decodeURIComponent(raw).replace(/^@/, "").trim();
}

export function picpayPayUrl(user: string, amount?: number) {
  const name = picpayUsername(user);
  if (!name) return "";
  const base = `https://picpay.me/${encodeURIComponent(name)}`;
  if (!amount || amount <= 0) return base;
  return `${base}/${amount.toFixed(2)}`;
}
