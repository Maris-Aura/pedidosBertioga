import { catalogFromSnapshot } from "@/lib/catalog-from-snapshot";
import {
  createPixCharge,
  friendlyMpError,
  isMpPixQrUnavailable,
  MP_PIX_KEY_MESSAGE,
} from "@/lib/mercadopago";
import { buildPixCopyPaste } from "@/lib/pix";
import { loadStoreMercadoPago } from "@/lib/store-mercadopago";
import { appOrigin, mpNotificationUrl } from "@/lib/app-origin";
import { priceCheckout, type CheckoutLine } from "@/lib/order-pricing";
import { loadRemoteStore } from "@/lib/remote-store";
import { listRemoteOrders, saveRemoteOrder } from "@/lib/remote-orders";
import { isValidScheduleSlot } from "@/lib/order-schedule";
import { storeIsReceivingOrders } from "@/lib/store-hours";
import { digitsOnly } from "@/lib/format";
import { createPicPayCharge } from "@/lib/picpay-api";
import { loadStorePicPay } from "@/lib/store-picpay";
import type {
  Order,
  OrderItem,
  OrderType,
  OrderWithDetails,
  PaymentDetail,
  PaymentMethod,
  PaymentStatus,
} from "@/lib/types";
import type { NextRequest } from "next/server";

export type ServerCheckoutInput = {
  storeId: string;
  storeSlug?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  customerDocument?: string | null;
  orderType: OrderType;
  address: string | null;
  neighborhoodId: string | null;
  paymentMethod: PaymentMethod;
  paymentDetail?: PaymentDetail | null;
  changeFor?: number | null;
  notes?: string | null;
  couponCode?: string | null;
  scheduled_for?: string | null;
  lines: CheckoutLine[];
};

const METHODS: PaymentMethod[] = ["pix", "card_online", "card", "cash", "picpay"];

function uid(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

export async function runServerCheckout(request: NextRequest, input: ServerCheckoutInput) {
  if (!METHODS.includes(input.paymentMethod)) {
    return { error: "Forma de pagamento inválida.", status: 400 as const };
  }

  const loaded = await loadRemoteStore(input.storeId);
  if (!loaded.data) {
    return { error: "Loja não encontrada.", status: 404 as const };
  }
  const catalog = catalogFromSnapshot(loaded.data, { includeSoldOut: true });
  if (!catalog) {
    return { error: "Loja indisponível.", status: 404 as const };
  }
  const scheduledFor = input.scheduled_for?.trim() || null;
  if (catalog.store.paused_high_demand) {
    return { error: "A loja está pausada por alta demanda. Tente em alguns minutos.", status: 409 as const };
  }
  if (scheduledFor) {
    if (!isValidScheduleSlot(catalog.store, scheduledFor)) {
      return {
        error: "Escolha um dia e horário em que a loja esteja aberta.",
        status: 400 as const,
      };
    }
  } else if (!storeIsReceivingOrders(catalog.store)) {
    return {
      error: "A loja está fechada. Escolha um horário para agendar o pedido.",
      status: 409 as const,
    };
  }

  const phone = digitsOnly(input.customerPhone);
  const name = input.customerName.trim();
  if (!name || phone.length < 11) {
    return {
      error: "Informe o WhatsApp com DDD e 9 dígitos, e o nome.",
      status: 400 as const,
    };
  }
  if (input.orderType === "delivery" && !input.address?.trim()) {
    return { error: "Informe o endereço da entrega.", status: 400 as const };
  }

  const mp = await loadStoreMercadoPago(input.storeId);
  const mpOn = Boolean(mp);
  const picpayApi = await loadStorePicPay(input.storeId);
  const storePix = catalog.store.pix_key?.trim() ?? "";
  const online =
    (input.paymentMethod === "pix" && mpOn) ||
    input.paymentMethod === "card_online" ||
    (input.paymentMethod === "picpay" && Boolean(picpayApi));
  if (input.paymentMethod === "pix" && !mpOn && !storePix) {
    return {
      error: "Esta loja ainda não tem chave Pix. Pague na entrega.",
      status: 400 as const,
    };
  }
  const needsMpPayer =
    input.paymentMethod === "card_online" || (input.paymentMethod === "pix" && mpOn);
  if (needsMpPayer) {
    const email = input.customerEmail?.trim() ?? "";
    if (!email.includes("@")) {
      return { error: "Informe um e-mail para o pagamento online.", status: 400 as const };
    }
    if (digitsOnly(input.customerDocument ?? "").length !== 11) {
      return { error: "Informe o CPF de quem vai pagar.", status: 400 as const };
    }
    if (input.paymentMethod === "card_online" && !mpOn) {
      return {
        error: "Pagamento com cartão ainda não está ligado nesta loja.",
        status: 400 as const,
      };
    }
  }
  if (
    input.paymentMethod === "picpay" &&
    picpayApi &&
    digitsOnly(input.customerDocument ?? "").length !== 11
  ) {
    return { error: "Informe o CPF para pagar no PicPay.", status: 400 as const };
  }
  if (input.paymentMethod === "card" && !input.paymentDetail) {
    return { error: "Escolha crédito ou débito na maquininha.", status: 400 as const };
  }

  const listed = await listRemoteOrders(input.storeId);
  const previous = listed.orders.filter(
    (order) => order.customer_phone.replace(/\D/g, "") === phone,
  );
  const priced = priceCheckout({
    catalog,
    lines: input.lines,
    orderType: input.orderType,
    neighborhoodId: input.neighborhoodId,
    couponCode: input.couponCode,
    previousOrders: previous,
    phone,
    at: scheduledFor,
  });
  if (priced.error || !priced.items) {
    return { error: priced.error || "Não foi possível calcular o pedido.", status: 400 as const };
  }

  const onlineUnpaid = online;
  const autoAccept = Boolean(
    !scheduledFor &&
      catalog.store.auto_accept_orders &&
      storeIsReceivingOrders(catalog.store) &&
      !onlineUnpaid,
  );
  const displayNumber =
    Math.max(0, ...listed.orders.map((item) => item.display_number ?? 0)) + 1;

  let paymentStatus: PaymentStatus = online ? "pending" : "awaiting_delivery";
  const orderId = uid("ord");
  const order: Order = {
    id: orderId,
    store_id: input.storeId,
    customer_name: name,
    customer_phone: input.customerPhone.trim(),
    order_type: input.orderType,
    address: input.orderType === "delivery" ? input.address?.trim() ?? null : null,
    neighborhood_id: input.orderType === "delivery" ? input.neighborhoodId : null,
    payment_method: input.paymentMethod,
    change_for:
      input.paymentMethod === "cash" && input.changeFor && input.changeFor > 0
        ? input.changeFor
        : null,
    status: autoAccept ? "preparing" : "pending",
    total_amount: priced.total,
    courier_id: null,
    notes: input.notes?.trim() || null,
    created_at: new Date().toISOString(),
    coupon_code: priced.couponCode,
    discount: priced.discount,
    display_number: displayNumber,
    payment_status: paymentStatus,
    customer_document: digitsOnly(input.customerDocument ?? "") || null,
    customer_email: input.customerEmail?.trim() || null,
    payment_detail: input.paymentMethod === "card" ? input.paymentDetail ?? null : null,
    scheduled_for: scheduledFor,
  };

  const items: OrderItem[] = priced.items.map((item) => ({
    ...item,
    id: uid("item"),
    order_id: order.id,
  }));

  let hydrated: OrderWithDetails = {
    ...order,
    items,
    neighborhood: priced.neighborhood,
    courier: null,
  };

  if (input.paymentMethod === "pix" && !mp && storePix) {
    hydrated = {
      ...hydrated,
      mp_qr_code: buildPixCopyPaste({
        pixKey: storePix,
        merchantName: catalog.store.name,
        amount: priced.total,
        txid: order.id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 25) || "PEDIDO",
      }),
      payment_status: "pending",
    };
  }

  if (input.paymentMethod === "pix" && mp) {
    try {
      const pix = await createPixCharge({
        accessToken: mp.accessToken,
        orderId: order.id,
        amount: priced.total,
        description: `${catalog.store.name} #${String(displayNumber).padStart(4, "0")}`,
        email: order.customer_email || "cliente@pedido.local",
        name,
        document: order.customer_document || "",
        notificationUrl: mpNotificationUrl(request, input.storeId),
      });
      hydrated = {
        ...hydrated,
        mp_payment_id: pix.paymentId,
        mp_qr_code: pix.qrCode,
        mp_qr_base64: pix.qrBase64,
        mp_ticket_url: pix.ticketUrl,
        payment_status: "pending",
      };
    } catch (error) {
      const storePix = catalog.store.pix_key?.trim();
      if (isMpPixQrUnavailable(error) && storePix) {
        hydrated = {
          ...hydrated,
          mp_qr_code: buildPixCopyPaste({
            pixKey: storePix,
            merchantName: catalog.store.name,
            amount: priced.total,
            txid: order.id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 25) || "PEDIDO",
          }),
          payment_status: "pending",
        };
      } else {
        return {
          error: isMpPixQrUnavailable(error)
            ? MP_PIX_KEY_MESSAGE
            : friendlyMpError(error, "Falha ao gerar o Pix."),
          status: 502 as const,
        };
      }
    }
  }

  if (input.paymentMethod === "picpay") {
    const creds = picpayApi;
    if (creds && order.customer_document) {
      try {
        const origin = appOrigin(request);
        const slug = input.storeSlug || "";
        const charge = await createPicPayCharge({
          creds,
          referenceId: order.id,
          value: priced.total,
          customerName: name,
          customerPhone: phone,
          document: order.customer_document,
          callbackUrl: `${origin}/api/picpay/callback`,
          returnUrl: slug ? `${origin}/${slug}/status/${order.id}` : origin,
        });
        hydrated = {
          ...hydrated,
          picpay_reference: charge.referenceId,
          picpay_payment_url: charge.paymentUrl,
          picpay_qr: charge.qrBase64,
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Falha no PicPay.";
        return { error: message, status: 502 as const };
      }
    }
  }

  await saveRemoteOrder(hydrated);

  return {
    error: null as string | null,
    status: 200 as const,
    order: hydrated,
    publicKey: mp?.publicKey ?? "",
    mercadopago: mpOn,
    needsCard: input.paymentMethod === "card_online",
    preferenceId: "",
    initPoint: "",
  };
}
