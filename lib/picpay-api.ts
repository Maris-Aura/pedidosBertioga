import { digitsOnly } from "@/lib/format";

export type PicPayCredentials = {
  clientId: string;
  clientSecret: string;
  sellerToken: string;
};

export type PicPayCharge = {
  referenceId: string;
  paymentUrl: string;
  qrBase64: string | null;
  expiresAt?: string;
};

type TokenCache = { token: string; expiresAt: number };
const tokens = new Map<string, TokenCache>();

function buyerName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] || "Cliente",
    lastName: parts.slice(1).join(" ") || "Pedido",
  };
}

export function isPicPayPaidStatus(status: string) {
  const value = status.trim().toLowerCase();
  return value === "paid" || value === "completed";
}

export function isPicPayExpiredStatus(status: string) {
  const value = status.trim().toLowerCase();
  return value === "expired" || value === "refunded" || value === "cancelled" || value === "canceled";
}

async function accessToken(creds: PicPayCredentials) {
  const cached = tokens.get(creds.clientId);
  if (cached && cached.expiresAt > Date.now() + 15_000) return cached.token;

  const response = await fetch("https://api.picpay.com/oauth2/token", {
    method: "POST",
    headers: { accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "client_credentials",
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
    }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    message?: string;
  };
  if (!response.ok || !data.access_token) {
    throw new Error(data.message || "PicPay recusou as credenciais.");
  }
  tokens.set(creds.clientId, {
    token: data.access_token,
    expiresAt: Date.now() + Math.max(60, (data.expires_in ?? 300) - 30) * 1000,
  });
  return data.access_token;
}

export async function createPicPayCharge(input: {
  creds: PicPayCredentials;
  referenceId: string;
  value: number;
  customerName: string;
  customerPhone: string;
  document: string;
  callbackUrl: string;
  returnUrl: string;
}): Promise<PicPayCharge> {
  const token = await accessToken(input.creds);
  const name = buyerName(input.customerName);
  const document = digitsOnly(input.document);
  const phone = digitsOnly(input.customerPhone);
  const expiresAt = new Date(Date.now() + 40 * 60 * 1000).toISOString();

  const response = await fetch("https://api.picpay.com/ecommerce/v2/payments", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      referenceId: input.referenceId,
      callbackUrl: input.callbackUrl,
      returnUrl: input.returnUrl,
      value: Number(input.value.toFixed(2)),
      expiresAt,
      buyer: {
        firstName: name.firstName,
        lastName: name.lastName,
        document,
        phone: phone.startsWith("55") ? phone : `55${phone}`,
      },
    }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    referenceId?: string;
    paymentUrl?: string;
    qrcode?: { content?: string; base64?: string };
    message?: string;
    error?: string;
  };
  if (!response.ok || !data.paymentUrl) {
    throw new Error(data.message || data.error || "Não foi possível criar a cobrança PicPay.");
  }
  return {
    referenceId: data.referenceId || input.referenceId,
    paymentUrl: data.paymentUrl,
    qrBase64: data.qrcode?.base64 ?? null,
    expiresAt,
  };
}

export async function readPicPayStatus(creds: PicPayCredentials, referenceId: string) {
  const token = await accessToken(creds);
  const response = await fetch(
    `https://api.picpay.com/ecommerce/v2/payments/${encodeURIComponent(referenceId)}/status`,
    { headers: { Authorization: `Bearer ${token}`, accept: "application/json" } },
  );
  const data = (await response.json().catch(() => ({}))) as {
    status?: string;
    authorizationId?: string;
    message?: string;
  };
  if (!response.ok) {
    throw new Error(data.message || "Não foi possível consultar o PicPay.");
  }
  return {
    status: data.status ?? "pending",
    authorizationId: data.authorizationId ?? "",
  };
}
