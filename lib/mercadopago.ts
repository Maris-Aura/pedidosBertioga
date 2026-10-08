import MercadoPagoConfig, { Payment, Preference } from "mercadopago";
import { createHmac, timingSafeEqual } from "crypto";
import type { PaymentStatus } from "@/lib/types";

export type MpCredentials = {
  publicKey: string;
  accessToken: string;
  webhookSecret: string;
};

export function envMpStoreId() {
  return process.env.MERCADOPAGO_STORE_ID?.trim() || "store-acai";
}

export function envMpCredentials(): MpCredentials | null {
  const publicKey = process.env.NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY?.trim() ?? "";
  const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim() ?? "";
  const webhookSecret = process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim() ?? "";
  if (!publicKey || !accessToken) return null;
  return { publicKey, accessToken, webhookSecret };
}

function client(accessToken: string) {
  const token = accessToken.trim();
  if (!token) throw new Error("Mercado Pago sem ACCESS_TOKEN.");
  return new MercadoPagoConfig({ accessToken: token, options: { timeout: 8000 } });
}

export function paymentStatusFromMp(status?: string | null): PaymentStatus {
  const value = (status ?? "").toLowerCase();
  if (value === "approved") return "paid";
  if (value === "expired" || value === "cancelled" || value === "canceled" || value === "rejected") {
    return "expired";
  }
  return "pending";
}

export const MP_PIX_KEY_MESSAGE =
  "A conta Mercado Pago desta loja ainda não tem chave Pix para gerar o QR. No app Mercado Pago, abra Pix → Gerenciar chaves e cadastre uma chave aleatória. Depois tente o pagamento de novo.";

function mpErrorBits(error: unknown) {
  const bits: string[] = [];
  const codes: number[] = [];
  if (error instanceof Error && error.message) bits.push(error.message);
  if (error && typeof error === "object") {
    const body = error as { error?: string; causes?: unknown[]; cause?: unknown[] };
    if (body.error) bits.push(body.error);
    const causes = Array.isArray(body.causes)
      ? body.causes
      : Array.isArray(body.cause)
        ? body.cause
        : [];
    for (const cause of causes) {
      if (!cause || typeof cause !== "object") continue;
      const item = cause as { code?: unknown; description?: unknown };
      if (item.description) bits.push(String(item.description));
      const code = Number(item.code);
      if (Number.isFinite(code)) codes.push(code);
    }
  }
  const text = bits
    .join(" ")
    .replace(/\bnull\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return { text, codes };
}

export function isMpPixQrUnavailable(error: unknown) {
  const { text, codes } = mpErrorBits(error);
  const lower = text.toLowerCase();
  return (
    codes.includes(13253) ||
    lower.includes("chave habilitada") ||
    lower.includes("key enabled for qr") ||
    lower.includes("renderização de qr") ||
    lower.includes("renderizacao de qr")
  );
}

export function cardDeclineMessage(detail?: string | null) {
  const key = (detail ?? "").toLowerCase();
  const reasons: Record<string, string> = {
    cc_rejected_bad_filled_card_number: "O número do cartão está incompleto ou inválido.",
    cc_rejected_bad_filled_date: "A validade do cartão está errada.",
    cc_rejected_bad_filled_security_code: "O CVV do cartão está errado.",
    cc_rejected_bad_filled_other: "Confira nome, CPF e e-mail do pagamento.",
    cc_rejected_high_risk: "O banco recusou por segurança. Pague no Mercado Pago ou no Pix.",
    cc_rejected_blacklist: "O banco recusou este cartão. Tente outro ou Pix.",
    cc_rejected_call_for_authorize: "Ligue para o banco e autorize a compra, ou pague no Mercado Pago.",
    cc_rejected_card_disabled: "Este cartão está bloqueado para compra na internet.",
    cc_rejected_duplicated_payment: "Essa cobrança já foi tentada. Espere um pouco ou use Pix.",
    cc_rejected_insufficient_amount: "Não tem limite ou saldo neste cartão.",
    cc_rejected_invalid_installments: "Este cartão não aceita essas parcelas.",
    cc_rejected_max_attempts: "Muitas tentativas. Use Pix ou pague no Mercado Pago.",
    cc_rejected_other_reason: "O banco recusou. Tente outro cartão, Pix ou Mercado Pago.",
    cc_rejected_card_type_not_allowed: "Esta loja não aceita essa bandeira neste cartão.",
    cc_rejected_3ds_challenge: "A confirmação do banco não foi concluída. Tente de novo.",
    rejected_high_risk: "O banco recusou por segurança. Pague no Mercado Pago ou no Pix.",
  };
  return (
    reasons[key] ||
    "O banco não aprovou este cartão. Tente outro, use Pix ou pague no Mercado Pago."
  );
}

export function friendlyMpError(error: unknown, fallback = "Não deu para gerar o pagamento agora.") {
  if (isMpPixQrUnavailable(error)) return MP_PIX_KEY_MESSAGE;
  const { text } = mpErrorBits(error);
  if (!text) return fallback;
  if (/unauthorized|invalid.?access.?token|authentication/i.test(text)) {
    return "As chaves do Mercado Pago desta loja estão inválidas. Cole de novo em Site → Pagamento.";
  }
  return fallback;
}

function splitName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] || "Cliente",
    lastName: parts.slice(1).join(" ") || "Pedido",
  };
}

export async function createPixCharge(input: {
  accessToken: string;
  orderId: string;
  amount: number;
  description: string;
  email: string;
  name: string;
  document: string;
  notificationUrl: string;
}) {
  const payment = new Payment(client(input.accessToken));
  const person = splitName(input.name);
  const expires = new Date(Date.now() + 35 * 60 * 1000).toISOString();
  const created = await payment.create({
    body: {
      transaction_amount: Number(input.amount.toFixed(2)),
      description: input.description,
      payment_method_id: "pix",
      payer: {
        email: input.email,
        first_name: person.firstName,
        last_name: person.lastName,
        identification: input.document
          ? { type: "CPF", number: input.document }
          : undefined,
      },
      external_reference: input.orderId,
      notification_url: input.notificationUrl,
      date_of_expiration: expires,
    },
    requestOptions: { idempotencyKey: `pix-${input.orderId}` },
  });
  const tx = created.point_of_interaction?.transaction_data;
  const qrCode = tx?.qr_code ?? "";
  if (!qrCode) {
    throw new Error(
      "Usuário coletor sem chave habilitada para renderização de QR",
    );
  }
  return {
    paymentId: String(created.id ?? ""),
    status: created.status ?? "pending",
    qrCode,
    qrBase64: tx?.qr_code_base64 ?? "",
    ticketUrl: tx?.ticket_url ?? "",
  };
}

export async function createCardCharge(input: {
  accessToken: string;
  orderId: string;
  amount: number;
  description: string;
  email: string;
  token: string;
  paymentMethodId: string;
  installments: number;
  issuerId?: string;
  identification?: { type: string; number: string };
  notificationUrl: string;
}) {
  const payment = new Payment(client(input.accessToken));
  const issuer = Number(input.issuerId);
  const created = await payment.create({
    body: {
      transaction_amount: Number(input.amount.toFixed(2)),
      token: input.token,
      description: input.description,
      installments: input.installments || 1,
      payment_method_id: input.paymentMethodId,
      issuer_id: Number.isFinite(issuer) && issuer > 0 ? issuer : undefined,
      payer: {
        email: input.email,
        identification: input.identification,
      },
      external_reference: input.orderId,
      notification_url: input.notificationUrl,
      capture: true,
      binary_mode: false,
      three_d_secure_mode: "optional",
    },
    requestOptions: { idempotencyKey: `card-${input.orderId}-${input.token.slice(-8)}` },
  });
  return {
    paymentId: String(created.id ?? ""),
    status: created.status ?? "rejected",
    statusDetail: created.status_detail ?? "",
    threeDs:
      created.three_ds_info?.external_resource_url && created.three_ds_info.creq
        ? {
            url: created.three_ds_info.external_resource_url,
            creq: created.three_ds_info.creq,
          }
        : null,
  };
}

export async function createWalletPreference(input: {
  accessToken: string;
  orderId: string;
  amount: number;
  title: string;
  email: string;
  name: string;
  document?: string;
  notificationUrl: string;
  successUrl: string;
  pendingUrl: string;
  failureUrl: string;
}) {
  const preference = new Preference(client(input.accessToken));
  const person = splitName(input.name);
  const created = await preference.create({
    body: {
      items: [
        {
          id: input.orderId,
          title: input.title.slice(0, 120),
          quantity: 1,
          unit_price: Number(input.amount.toFixed(2)),
          currency_id: "BRL",
        },
      ],
      payer: {
        email: input.email,
        name: person.firstName,
        surname: person.lastName,
        identification: input.document
          ? { type: "CPF", number: input.document }
          : undefined,
      },
      external_reference: input.orderId,
      notification_url: input.notificationUrl,
      back_urls: {
        success: input.successUrl,
        pending: input.pendingUrl,
        failure: input.failureUrl,
      },
      auto_return: "approved",
      statement_descriptor: input.title.replace(/[^a-zA-Z0-9 ]/g, "").slice(0, 22) || "PEDIDO",
      payment_methods: {
        installments: 1,
      },
    },
    requestOptions: { idempotencyKey: `pref-wallet-${input.orderId}` },
  });
  return {
    preferenceId: String(created.id ?? ""),
    initPoint: created.init_point || created.sandbox_init_point || "",
  };
}

export async function readMpPayment(paymentId: string, accessToken: string) {
  const payment = new Payment(client(accessToken));
  const current = await payment.get({ id: paymentId });
  return {
    paymentId: String(current.id ?? paymentId),
    status: current.status ?? "pending",
    externalReference: current.external_reference ?? "",
    qrCode: current.point_of_interaction?.transaction_data?.qr_code ?? "",
    qrBase64: current.point_of_interaction?.transaction_data?.qr_code_base64 ?? "",
    ticketUrl: current.point_of_interaction?.transaction_data?.ticket_url ?? "",
  };
}

export async function findMpPaymentByOrder(orderId: string, accessToken: string) {
  const payment = new Payment(client(accessToken));
  const found = await payment.search({
    options: {
      external_reference: orderId,
      sort: "date_created",
      criteria: "desc",
    },
  });
  const current = found.results?.[0];
  if (!current?.id) return null;
  return readMpPayment(String(current.id), accessToken);
}

export function verifyMpWebhook(input: {
  secret: string;
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string;
}) {
  if (!input.secret) return true;
  if (!input.xSignature || !input.xRequestId || !input.dataId) return false;
  const parts = Object.fromEntries(
    input.xSignature.split(",").map((chunk) => {
      const [key, ...rest] = chunk.trim().split("=");
      return [key, rest.join("=")];
    }),
  ) as { ts?: string; v1?: string };
  if (!parts.ts || !parts.v1) return false;
  const dataId = /[a-z]/i.test(input.dataId) ? input.dataId.toLowerCase() : input.dataId;
  const manifest = `id:${dataId};request-id:${input.xRequestId};ts:${parts.ts};`;
  const expected = createHmac("sha256", input.secret).update(manifest).digest("hex");
  const left = Buffer.from(expected, "hex");
  const right = Buffer.from(parts.v1, "hex");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
