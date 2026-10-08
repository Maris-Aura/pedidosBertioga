"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCart } from "@/context/CartContext";
import {
  findCoupon,
  getOrdersByPhone,
  getStoreCatalog,
  mergeRemoteOrders,
} from "@/lib/demo-db";
import { pullOrdersByPhone } from "@/lib/orders-sync";
import {
  buildLoyaltyProfile,
  latestCustomerName,
  loyaltyDiscountAmount,
} from "@/lib/loyalty";
import { LoyaltyBadge } from "./LoyaltyBadge";
import { applyCoupon, normalizeCouponCode } from "@/lib/coupons";
import { extraDeliveryFees, storeAvailability, storeIsReceivingOrders } from "@/lib/store-hours";
import {
  listScheduleSlots,
  storeAllowsScheduledOrders,
} from "@/lib/order-schedule";
import { SchedulePicker } from "./SchedulePicker";
import { composeStreetAddress, fullDeliveryAddress, splitStreetAddress } from "@/lib/maps";
import {
  customerPicPayReceiptMessage,
  customerPixReceiptMessage,
} from "@/lib/dispatch";
import { StoreWhatsAppButton } from "./StoreWhatsAppButton";
import { buildPixCopyPaste } from "@/lib/pix";
import { picpayUsername } from "@/lib/picpay";
import {
  contrastText,
  digitsOnly,
  formatCpf,
  formatCurrency,
  formatPhone,
  orderNumberLabel,
  phoneIsComplete,
} from "@/lib/format";
import type {
  Neighborhood,
  OrderWithDetails,
  PaymentDetail,
  PaymentMethod,
  StoreCatalog,
} from "@/lib/types";
import { Trash2 } from "lucide-react";
import { FieldNotice } from "@/components/ui/Notice";
import { MercadoPagoMark } from "@/components/ui/MercadoPagoMark";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { MapPreview } from "@/components/ui/MapPreview";
import { PixBlock } from "./PixBlock";
import { PicPayBlock } from "./PicPayBlock";
import { clearCheckoutDraft, readCheckoutDraft, saveCheckoutDraft } from "@/lib/checkout-draft";
import { patchCustomerProfile, readCustomerProfile } from "@/lib/customer-profile";
import { checkoutEtaHint } from "@/lib/order-eta";
import { detectDeviceWallets, type DeviceWallets } from "@/lib/device-wallets";

const MercadoPagoPaySheet = dynamic(
  () => import("./MercadoPagoPaySheet").then((mod) => mod.MercadoPagoPaySheet),
  { ssr: false },
);
const MercadoPagoAppFallback = dynamic(
  () => import("./MercadoPagoCardBrick").then((mod) => mod.MercadoPagoAppFallback),
  { ssr: false },
);

export function CheckoutForm({ storeSlug }: { storeSlug: string }) {
  const router = useRouter();
  const { store, items, subtotal, removeItem, updateQuantity, clear } = useCart();
  const [catalog, setCatalog] = useState<StoreCatalog | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [orderType, setOrderType] = useState<"delivery" | "pickup">("delivery");
  const [neighborhoodId, setNeighborhoodId] = useState("");
  const [street, setStreet] = useState("");
  const [number, setNumber] = useState("");
  const [complement, setComplement] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("pix");
  const userPickedPay = useRef(false);
  const [deviceWallets, setDeviceWallets] = useState<DeviceWallets>({
    googlePay: false,
    applePay: false,
    android: false,
    ios: false,
  });
  const [changeFor, setChangeFor] = useState("");
  const [notes, setNotes] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [couponError, setCouponError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [privacyOk, setPrivacyOk] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [cpf, setCpf] = useState("");
  const [email, setEmail] = useState("");
  const [machineType, setMachineType] = useState<PaymentDetail>("credit");
  const [picpayReady, setPicpayReady] = useState(Boolean(store.picpay_api));
  const [mpEnabled, setMpEnabled] = useState(false);
  const [mpPublicKey, setMpPublicKey] = useState("");
  const [cardOrder, setCardOrder] = useState<OrderWithDetails | null>(null);
  const [changingPhone, setChangingPhone] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [scheduledFor, setScheduledFor] = useState<string | null>(null);

  function persistCustomer() {
    if (phoneIsComplete(phone)) {
      patchCustomerProfile({
        phone,
        name: name.trim(),
        cpf: digitsOnly(cpf),
        email: email.trim(),
      });
    }
    saveCheckoutDraft(storeSlug, {
      name: name.trim(),
      phone,
      orderType,
      neighborhoodId,
      street,
      number,
      complement,
    });
  }

  useEffect(() => {
    const fill = (force: boolean) => {
      const data = getStoreCatalog(storeSlug);
      setCatalog(data);
      const profile = readCustomerProfile();
      const draft = readCheckoutDraft(storeSlug);
      const savedPhone = (draft?.phone || profile.phone).trim();
      const savedName = (draft?.name || profile.name).trim();
      if (savedPhone) {
        setPhone((current) =>
          !force && phoneIsComplete(current) ? current : formatPhone(savedPhone),
        );
      }
      if (savedName) {
        setName((current) => (!force && current.trim() ? current : savedName));
      }
      if (profile.cpf) {
        setCpf((current) => (digitsOnly(current).length === 11 ? current : formatCpf(profile.cpf)));
      }
      if (profile.email) {
        setEmail((current) => (current.trim() ? current : profile.email));
      }
      if (!force) {
        setHydrated(true);
        return;
      }
      if (draft) {
        setOrderType(draft.orderType);
        if (draft.neighborhoodId) setNeighborhoodId(draft.neighborhoodId);
        else if (data?.neighborhoods[0]) setNeighborhoodId(data.neighborhoods[0].id);
        if (draft.street) setStreet(draft.street);
        if (draft.number) setNumber(draft.number);
        if (draft.complement) setComplement(draft.complement);
      } else if (data?.neighborhoods[0]) {
        setNeighborhoodId((current) => current || data.neighborhoods[0].id);
      }
      setHydrated(true);
    };
    fill(true);
    const onShow = (event: Event) => {
      const persisted = "persisted" in event && Boolean((event as { persisted?: boolean }).persisted);
      fill(persisted);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [storeSlug]);

  useEffect(() => {
    if (!store.id) return;
    void fetch(`/api/picpay/ready?storeId=${encodeURIComponent(store.id)}`)
      .then((response) => response.json())
      .then((data: { ready?: boolean }) => setPicpayReady(Boolean(data.ready)))
      .catch(() => setPicpayReady(Boolean(store.picpay_api)));
    void fetch(`/api/payments/config?storeId=${encodeURIComponent(store.id)}`)
      .then((response) => response.json())
      .then((data: { enabled?: boolean; publicKey?: string }) => {
        setMpEnabled(Boolean(data.enabled));
        setMpPublicKey(data.publicKey ?? "");
      })
      .catch(() => undefined);
    void detectDeviceWallets().then(setDeviceWallets);
  }, [store.id, store.picpay_api]);

  const phoneKey = digitsOnly(phone);

  useEffect(() => {
    if (!phoneIsComplete(phoneKey)) return;
    const saved = readCustomerProfile();
    const savedForPhone =
      digitsOnly(saved.phone) === phoneKey && saved.name.trim() ? saved.name.trim() : "";
    if (savedForPhone) {
      setName(savedForPhone);
      setEditingName(false);
    } else {
      setEditingName(false);
      const fromOrders = latestCustomerName(getOrdersByPhone(store.id, phone), phone);
      if (fromOrders) setName(fromOrders);
    }
    if (!catalog) return;
    let cancelled = false;
    void pullOrdersByPhone(catalog.store.id, phone).then(() => {
      if (cancelled) return;
      const latest = readCustomerProfile();
      if (digitsOnly(latest.phone) === phoneKey && latest.name.trim()) {
        setName(latest.name.trim());
        return;
      }
      const fromOrders = latestCustomerName(getOrdersByPhone(catalog.store.id, phone), phone);
      if (fromOrders) setName(fromOrders);
    });
    return () => {
      cancelled = true;
    };
    // O nome da API só entra se este WhatsApp ainda não tiver nome gravado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phoneKey, catalog?.store.id, store.id]);

  useEffect(() => {
    if (!hydrated || !phoneIsComplete(phoneKey)) return;
    patchCustomerProfile({
      phone,
      name: name.trim(),
      cpf: digitsOnly(cpf),
      email: email.trim(),
    });
  }, [hydrated, phone, phoneKey, name, cpf, email]);

  useEffect(() => {
    if (machineType === "vr") setMachineType("credit");
  }, [machineType]);

  useEffect(() => {
    if (changingPhone && phoneIsComplete(phoneKey)) setChangingPhone(false);
  }, [changingPhone, phoneKey]);

  useEffect(() => {
    if (!hydrated) return;
    persistCustomer();
    window.addEventListener("pagehide", persistCustomer);
    document.addEventListener("visibilitychange", persistCustomer);
    return () => {
      persistCustomer();
      window.removeEventListener("pagehide", persistCustomer);
      document.removeEventListener("visibilitychange", persistCustomer);
    };
  }, [hydrated, storeSlug, name, phone, orderType, neighborhoodId, street, number, complement, cpf, email]);

  const open = storeIsReceivingOrders(store);
  const canSchedule = storeAllowsScheduledOrders(store);
  const slots = useMemo(() => listScheduleSlots(store), [store]);
  useEffect(() => {
    if (!open && canSchedule && !scheduledFor && slots[0]) {
      setScheduledFor(slots[0].iso);
    }
  }, [open, canSchedule, scheduledFor, slots]);
  const selectedNeighborhood: Neighborhood | undefined = catalog?.neighborhoods.find(
    (item) => item.id === neighborhoodId,
  );
  const extras = extraDeliveryFees(store, scheduledFor ? new Date(scheduledFor) : new Date());
  const baseFee = orderType === "delivery" ? (selectedNeighborhood?.delivery_fee ?? 0) : 0;
  const extraFee = orderType === "delivery" ? extras.total : 0;
  const deliveryFee = baseFee + extraFee;
  const previous = getOrdersByPhone(store.id, phone);
  const loyalty = buildLoyaltyProfile(previous, phone, store.loyalty);
  const knownName = loyalty.knownName;
  const coupon = couponCode ? findCoupon(store.id, normalizeCouponCode(couponCode)) : null;
  const couponResult = applyCoupon(coupon, subtotal, previous.length === 0);
  const loyaltyOff = loyaltyDiscountAmount(loyalty.tier, store.loyalty, subtotal);
  const discount = Math.min(subtotal, couponResult.discount + loyaltyOff);
  const total = Math.max(0, subtotal + deliveryFee - discount);
  const address = composeStreetAddress(street, number, complement);
  const mapsQuery =
    orderType === "delivery"
      ? fullDeliveryAddress(address, selectedNeighborhood?.name)
      : "";
  const ink = contrastText(store.primary_color);
  const savedAddresses = [
    ...new Map(
      previous
        .filter((order) => order.address)
        .map((order) => [
          `${order.address}|${order.neighborhood_id}`,
          {
            address: order.address ?? "",
            neighborhoodId: order.neighborhood_id ?? "",
          },
        ]),
    ).values(),
  ].slice(0, 5);

  useEffect(() => {
    setCouponError(couponCode && couponResult.error ? couponResult.error : null);
  }, [couponCode, couponResult.error]);

  const hasPixKey = Boolean(store.pix_key?.trim());
  const hasPicPay = picpayReady || Boolean(picpayUsername(store.picpay_user ?? ""));
  const hasGooglePay = deviceWallets.googlePay && mpEnabled;
  const hasApplePay = deviceWallets.applePay && mpEnabled;
  const offerGooglePay = mpEnabled && (hasGooglePay || deviceWallets.android);
  const offerApplePay = mpEnabled && hasApplePay && !offerGooglePay;
  const hasPhoneWallet = hasGooglePay || hasApplePay;
  const walletOptions = useMemo(
    () =>
      [
        ...(offerGooglePay
          ? [
              {
                value: "card_online" as const,
                title: "Google Pay",
                description: hasGooglePay
                  ? "Encontramos a carteira do Google neste celular. É a opção preferida."
                  : "Primeira opção se o celular tiver a carteira do Google.",
              },
            ]
          : offerApplePay
            ? [
                {
                  value: "card_online" as const,
                  title: "Apple Pay",
                  description: "Paga com a carteira do iPhone.",
                },
              ]
            : mpEnabled
              ? [
                  {
                    value: "card_online" as const,
                    title: "Mercado Pago",
                    description: "Use só se você tiver Mercado Pago no celular.",
                  },
                ]
              : []),
        ...(hasPicPay
          ? [
              {
                value: "picpay" as const,
                title: "PicPay",
                description: "Use só se você tiver o app PicPay.",
              },
            ]
          : []),
      ] satisfies { value: PaymentMethod; title: string; description: string }[],
    [offerGooglePay, offerApplePay, hasGooglePay, hasPicPay, mpEnabled],
  );
  const fallbackOptions = useMemo(
    () =>
      [
        ...(mpEnabled || hasPixKey
          ? [
              {
                value: "pix" as const,
                title: "Pix (app do seu banco)",
                description: mpEnabled
                  ? "QR e copia e cola no app do banco, sem precisar de carteira nem Mercado Pago."
                  : "QR e copia e cola com o valor exato. Envie o comprovante no WhatsApp.",
              },
            ]
          : []),
        {
          value: "card" as const,
          title: "Pagar na entrega — maquininha",
          description: "Crédito ou débito na hora da entrega.",
        },
        {
          value: "cash" as const,
          title: "Pagar na entrega — dinheiro",
          description: "Paga o motoboy. Pode informar o troco.",
        },
      ] satisfies { value: PaymentMethod; title: string; description: string }[],
    [mpEnabled, hasPixKey],
  );

  useEffect(() => {
    if (userPickedPay.current) {
      if (paymentMethod === "picpay" && !hasPicPay) {
        setPaymentMethod(hasPhoneWallet || mpEnabled ? "card_online" : hasPixKey ? "pix" : "card");
      } else if (paymentMethod === "card_online" && !mpEnabled) {
        setPaymentMethod(hasPixKey ? "pix" : "card");
      } else if (paymentMethod === "pix" && !mpEnabled && !hasPixKey) {
        setPaymentMethod("card");
      }
      return;
    }
    if (hasPhoneWallet) setPaymentMethod("card_online");
    else if (hasPixKey || mpEnabled) setPaymentMethod("pix");
    else setPaymentMethod("card");
  }, [paymentMethod, hasPicPay, hasPhoneWallet, mpEnabled, hasPixKey]);

  const onlinePay =
    (paymentMethod === "pix" && mpEnabled) ||
    paymentMethod === "card_online" ||
    (paymentMethod === "picpay" && picpayReady);

  const pixPreview =
    paymentMethod === "pix" && !mpEnabled && store.pix_key
      ? buildPixCopyPaste({
          pixKey: store.pix_key,
          merchantName: store.name,
          amount: total,
          txid: "PEDIDO",
        })
      : null;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!open && !scheduledFor) {
      setError("Escolha o dia e o horário para agendar o pedido.");
      return;
    }
    if (scheduledFor && !slots.some((slot) => slot.iso === scheduledFor)) {
      setError("Esse horário não está mais disponível. Escolha outro.");
      return;
    }
    const customerName = name.trim() || knownName;
    if (!phoneIsComplete(phone)) {
      setError("Informe o WhatsApp com DDD e 9 dígitos, por exemplo (13) 99999-0000.");
      return;
    }
    if (!customerName || !phone.trim()) {
      setError("Informe o WhatsApp e o nome para enviar o pedido.");
      return;
    }
    if (orderType === "delivery" && (!neighborhoodId || !street.trim() || !number.trim())) {
      setError("Selecione o bairro e informe o nome da rua e o número.");
      return;
    }
    if (couponCode && couponResult.error) {
      setError(couponResult.error);
      return;
    }
    if (!privacyOk) {
      setError("Confirme o uso dos dados só para este pedido.");
      return;
    }
    if (items.length === 0) return;
    if (
      ((paymentMethod === "pix" && mpEnabled) || paymentMethod === "card_online") &&
      (!email.trim().includes("@") || digitsOnly(cpf).length !== 11)
    ) {
      setError("Para pagar online, informe e-mail e CPF.");
      return;
    }
    if (paymentMethod === "picpay" && picpayReady && digitsOnly(cpf).length !== 11) {
      setError("Informe o CPF para pagar no PicPay.");
      return;
    }

    setSubmitting(true);
    const response = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storeId: store.id,
        storeSlug,
        customerName,
        customerPhone: phone,
        customerEmail: email.trim() || null,
        customerDocument: digitsOnly(cpf) || null,
        orderType,
        address: orderType === "delivery" ? address.trim() : null,
        neighborhoodId: orderType === "delivery" ? neighborhoodId : null,
        paymentMethod,
        paymentDetail: paymentMethod === "card" ? machineType : null,
        changeFor:
          paymentMethod === "cash" && changeFor
            ? Number(changeFor.replace(",", "."))
            : null,
        notes: notes.trim() || null,
        couponCode: coupon ? coupon.code : couponCode || null,
        scheduled_for: scheduledFor,
        lines: items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          observation: item.observation,
          options: item.optionsSelected.map((option) => ({
            optionTitle: option.optionTitle,
            name: option.name,
          })),
        })),
      }),
    });
    const payload = (await response.json()) as {
      error?: string;
      order?: OrderWithDetails;
      needsCard?: boolean;
      publicKey?: string;
    };
    if (!response.ok || !payload.order) {
      setSubmitting(false);
      setError(payload.error || "Não deu para enviar o pedido. Tente de novo.");
      return;
    }
    if (payload.needsCard) {
      mergeRemoteOrders([payload.order]);
      setMpPublicKey(payload.publicKey || mpPublicKey);
      setCardOrder(payload.order);
      setSubmitting(false);
      if (!(payload.publicKey || mpPublicKey)) {
        setError(
          "Não deu para abrir o cartão nesta página. Faça um pedido novo no Pix (app do seu banco) ou pague na entrega.",
        );
      }
      return;
    }
    mergeRemoteOrders([payload.order]);
    clear();
    clearCheckoutDraft(storeSlug);
    router.push(`/${storeSlug}/status/${payload.order.id}`);
  }

  if (cardOrder) {
    return (
      <div className="max-w-4xl mx-auto p-4 space-y-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <Link
          href={`/${storeSlug}`}
          onClick={() => persistCustomer()}
          className="text-xs text-gray-600 font-bold inline-flex"
        >
          ← Voltar ao cardápio
        </Link>
        <p className="text-xs font-bold text-gray-600">
          Pedido #{orderNumberLabel(cardOrder)} · {formatCurrency(cardOrder.total_amount)}
        </p>
        <section className="bg-white p-5 rounded-xl border space-y-3">
          <h2 className="font-bold text-lg">Pagamento</h2>
          {mpPublicKey ? (
            <MercadoPagoPaySheet
              publicKey={mpPublicKey}
              amount={cardOrder.total_amount}
              email={cardOrder.customer_email || email}
              orderId={cardOrder.id}
              documentNumber={cardOrder.customer_document || digitsOnly(cpf)}
              onPaid={(order) => {
                mergeRemoteOrders([order]);
                clear();
                clearCheckoutDraft(storeSlug);
                router.push(`/${storeSlug}/status/${order.id}`);
              }}
              onError={(message) => setError(message)}
              onChooseOther={() => {
                setCardOrder(null);
                setError(null);
                userPickedPay.current = true;
                setPaymentMethod(hasPixKey || mpEnabled ? "pix" : "card");
              }}
              walletLabel={
                hasGooglePay ? "Pagar com Google Pay" : hasApplePay ? "Pagar com Apple Pay" : "Pagar no Mercado Pago"
              }
            />
          ) : (
            <MercadoPagoAppFallback orderId={cardOrder.id} />
          )}
          {!mpPublicKey ? (
            <button
              type="button"
              onClick={() => {
                setCardOrder(null);
                setError(null);
                userPickedPay.current = true;
                setPaymentMethod(hasPixKey || mpEnabled ? "pix" : "card");
              }}
              className="w-full text-sm font-black py-2.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-950"
            >
              Escolher Pix ou pagar na entrega
            </button>
          ) : null}
          <FieldNotice message={error} />
        </section>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-4xl mx-auto p-6 bg-white rounded-2xl border text-center">
        <p className="font-bold">Seu carrinho está vazio.</p>
        <Link href={`/${storeSlug}`} className="text-sm underline mt-2 inline-block">
          Voltar ao cardápio
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="max-w-4xl mx-auto p-4 space-y-4 pb-[max(2rem,env(safe-area-inset-bottom))]"
    >
      <div className="flex justify-between gap-3">
        <Link
          href={`/${storeSlug}`}
          onClick={() => persistCustomer()}
          className="text-xs text-gray-600 font-bold inline-flex"
        >
          ← Voltar ao cardápio
        </Link>
        <Link href={`/${storeSlug}/conta`} className="text-xs font-bold text-slate-700">
          Meus pedidos
        </Link>
      </div>

      {!open ? (
        <div className="rounded-2xl px-4 py-3.5 bg-amber-600 text-white">
          <p className="font-black text-sm uppercase tracking-wide">Loja fechada agora</p>
          <p className="text-sm text-white/90 mt-0.5">
            {storeAvailability(store).reason}
          </p>
        </div>
      ) : null}

      <section className="bg-white p-5 rounded-xl border space-y-3">
        <h2 className="font-bold text-lg">Quando</h2>
        <SchedulePicker
          store={store}
          value={scheduledFor}
          required={!open}
          allowNow={open}
          onChange={setScheduledFor}
        />
      </section>

      <section className="bg-white p-5 rounded-xl border space-y-3">
        <h2 className="font-bold text-lg">Itens</h2>
        {items.map((item) => (
          <div key={item.id} className="flex justify-between gap-3 text-sm border-b pb-3">
            <div className="min-w-0">
              <div className="font-medium">{item.name}</div>
              {item.optionsSelected.length > 0 ? (
                <div className="text-xs text-gray-500">
                  {item.optionsSelected.map((option) => option.name).join(", ")}
                </div>
              ) : null}
              {item.observation ? (
                <div className="text-xs text-amber-700">Obs: {item.observation}</div>
              ) : null}
              <div className="mt-2">
                <QuantityStepper
                  value={item.quantity}
                  onChange={(value) => updateQuantity(item.id, value)}
                />
              </div>
            </div>
            <div className="flex flex-col items-end gap-2 shrink-0">
              <span className="font-bold">{formatCurrency(item.unitPrice * item.quantity)}</span>
              <button type="button" onClick={() => removeItem(item.id)} aria-label="Remover">
                <Trash2 className="size-4 text-gray-400" />
              </button>
            </div>
          </div>
        ))}
      </section>

      <section className="bg-white p-5 rounded-xl border space-y-3">
        <h2 className="font-bold text-lg">1. Dados do Cliente</h2>
        <p className="text-xs text-gray-500">
          O cadastro é o WhatsApp. Gravamos neste aparelho para você não
          precisar digitar de novo.
        </p>
        {phoneIsComplete(phoneKey) && !changingPhone ? (
          <div className="rounded-xl bg-slate-50 border px-3 py-2.5">
            <p className="text-[11px] font-bold text-gray-500">WhatsApp gravado</p>
            <div className="flex items-center justify-between gap-2 mt-0.5">
              <p className="font-bold text-sm">{formatPhone(phone)}</p>
              <button
                type="button"
                onClick={() => {
                  setChangingPhone(true);
                  setPhone("");
                }}
                className="text-xs font-bold underline"
              >
                Usar outro número
              </button>
            </div>
          </div>
        ) : (
          <label className="block text-xs font-bold text-gray-700">
            WhatsApp * (DDD + 9 dígitos)
            <input
              required
              inputMode="numeric"
              autoComplete="tel"
              value={phone}
              onChange={(event) => setPhone(formatPhone(event.target.value))}
              placeholder="(13) 99999-0000"
              className="mt-1 w-full border rounded-lg p-2 text-sm outline-none focus:ring-2 store-ring"
            />
            {phoneKey.length > 0 && phoneKey.length < 11 ? (
              <span className="mt-1 block text-[11px] font-bold text-amber-700">
                Faltam {11 - phoneKey.length} dígito{11 - phoneKey.length === 1 ? "" : "s"} — use o celular com 9 dígitos.
              </span>
            ) : null}
          </label>
        )}
        {phoneIsComplete(phoneKey) ? (
          <div className="flex flex-wrap items-center gap-2">
            <LoyaltyBadge profile={loyalty} store={store} />
            {loyalty.yearOrders > 0 ? (
              <span className="text-xs text-gray-500">
                {loyalty.yearOrders} pedido{loyalty.yearOrders === 1 ? "" : "s"}{" "}
                nesta loja neste ano
              </span>
            ) : (
              <span className="text-xs text-gray-500">Primeiro pedido neste WhatsApp</span>
            )}
          </div>
        ) : null}
        {phoneIsComplete(phoneKey) && (name.trim() || knownName) && !editingName ? (
          <div className="rounded-xl bg-slate-50 border px-3 py-2.5">
            <p className="text-[11px] font-bold text-gray-500">Nome neste WhatsApp</p>
            <div className="flex items-center justify-between gap-2 mt-0.5">
              <p className="font-bold text-sm">{name.trim() || knownName}</p>
              <button
                type="button"
                onClick={() => setEditingName(true)}
                className="text-xs font-bold underline"
              >
                Alterar nome
              </button>
            </div>
          </div>
        ) : (
          <label className="block text-xs font-bold text-gray-700">
            Seu nome *
            <input
              required={phoneIsComplete(phoneKey) && (!knownName || editingName)}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={
                phoneIsComplete(phoneKey) ? "Como devemos te chamar" : "Primeiro o WhatsApp"
              }
              disabled={!phoneIsComplete(phoneKey)}
              className="mt-1 w-full border rounded-lg p-2 text-sm outline-none focus:ring-2 store-ring disabled:bg-slate-50"
            />
            {editingName && name.trim() ? (
              <button
                type="button"
                onClick={() => setEditingName(false)}
                className="mt-1 text-xs font-bold underline"
              >
                Pronto
              </button>
            ) : null}
          </label>
        )}
      </section>

      <section className="bg-white p-5 rounded-xl border">
        <h2 className="font-bold text-lg mb-4">2. Entrega ou Retirada</h2>
        <div className="flex gap-4 mb-4">
          <label className="flex items-center gap-2 text-sm font-bold cursor-pointer">
            <input
              type="radio"
              checked={orderType === "delivery"}
              onChange={() => setOrderType("delivery")}
            />
            Delivery
          </label>
          <label className="flex items-center gap-2 text-sm font-bold cursor-pointer">
            <input
              type="radio"
              checked={orderType === "pickup"}
              onChange={() => setOrderType("pickup")}
            />
            Retirada na Loja
          </label>
        </div>
        {orderType === "pickup" ? (
          <p className="text-xs text-slate-600 bg-slate-50 border rounded-lg px-3 py-2 mb-3">
            {checkoutEtaHint(store, null, "pickup")}
          </p>
        ) : null}
        {orderType === "delivery" ? (
          <div className="space-y-3">
            {savedAddresses.length > 0 ? (
              <div className="space-y-1">
                <p className="text-xs font-bold text-gray-700">Endereços salvos</p>
                {savedAddresses.map((item) => (
                  <button
                    key={`${item.address}-${item.neighborhoodId}`}
                    type="button"
                    onClick={() => {
                      const parts = splitStreetAddress(item.address);
                      setStreet(parts.street);
                      setNumber(parts.number);
                      setComplement(parts.complement);
                      if (item.neighborhoodId) setNeighborhoodId(item.neighborhoodId);
                    }}
                    className="block w-full text-left text-xs bg-slate-50 border rounded-lg px-3 py-2"
                  >
                    {item.address}
                  </button>
                ))}
              </div>
            ) : null}
            <label className="block text-xs font-bold text-gray-700">
              Selecione o Bairro *
              <select
                value={neighborhoodId}
                onChange={(event) => setNeighborhoodId(event.target.value)}
                className="mt-1 w-full border rounded-lg p-2 text-sm"
              >
                {catalog?.neighborhoods.map((neighborhood) => (
                  <option key={neighborhood.id} value={neighborhood.id}>
                    {neighborhood.name} (Taxa: {formatCurrency(neighborhood.delivery_fee)}
                    {" · "}
                    {neighborhood.delivery_minutes ?? 20} min)
                  </option>
                ))}
              </select>
            </label>
            {selectedNeighborhood ? (
              <p className="text-xs text-slate-600 bg-slate-50 border rounded-lg px-3 py-2">
                {checkoutEtaHint(store, selectedNeighborhood, "delivery")}
              </p>
            ) : null}
            <div className="grid grid-cols-[1fr_7rem] gap-2">
              <label className="block text-xs font-bold text-gray-700">
                Nome da rua *
                <input
                  required={orderType === "delivery"}
                  value={street}
                  onChange={(event) => setStreet(event.target.value)}
                  placeholder="Ex: Rua das Palmeiras"
                  className="mt-1 w-full border rounded-lg p-2 text-sm"
                />
              </label>
              <label className="block text-xs font-bold text-gray-700">
                Número *
                <input
                  required={orderType === "delivery"}
                  value={number}
                  onChange={(event) => setNumber(event.target.value)}
                  placeholder="120"
                  className="mt-1 w-full border rounded-lg p-2 text-sm"
                />
              </label>
            </div>
            <label className="block text-xs font-bold text-gray-700">
              Complemento
              <input
                value={complement}
                onChange={(event) => setComplement(event.target.value)}
                placeholder="Apto, bloco, ponto de referência"
                className="mt-1 w-full border rounded-lg p-2 text-sm"
              />
            </label>
            <MapPreview query={mapsQuery} />
          </div>
        ) : null}
      </section>

      <section className="bg-white p-5 rounded-xl border">
        <h2 className="font-bold text-lg mb-4">3. Forma de Pagamento</h2>
        {walletOptions.length > 0 ? (
          <div className="space-y-2">
            <p className="text-xs font-black uppercase tracking-wide text-slate-500">
              Carteiras no celular
            </p>
            {walletOptions.map((option) => (
              <label
                key={option.value}
                className="flex items-start gap-2 p-3 border rounded-lg cursor-pointer hover:bg-gray-50"
              >
                <input
                  type="radio"
                  className="mt-1"
                  checked={paymentMethod === option.value}
                  onChange={() => {
                    userPickedPay.current = true;
                    setPaymentMethod(option.value);
                  }}
                />
                <div className="min-w-0">
                  <span className="font-bold text-sm flex items-center gap-2 flex-wrap">
                    {option.title}
                    {option.value === "card_online" && offerGooglePay ? (
                      <span className="text-[10px] font-black uppercase tracking-wide text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">
                        Preferida
                      </span>
                    ) : null}
                    {option.value === "card_online" && !offerGooglePay && !offerApplePay ? (
                      <MercadoPagoMark size={18} />
                    ) : null}
                  </span>
                  <span className="text-xs text-gray-500 block">{option.description}</span>
                </div>
              </label>
            ))}
          </div>
        ) : null}
        <p className="text-sm text-slate-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5 my-3">
          {hasPhoneWallet
            ? "Achamos uma carteira neste celular. Se ela não abrir, use Pix no app do banco ou pague na entrega."
            : "O site procura a carteira do Google primeiro. Se você não tiver Google Pay, Mercado Pago nem PicPay, faça Pix no app do banco ou pague na entrega."}
        </p>
        <p className="text-xs font-black uppercase tracking-wide text-slate-500 mb-2">
          Sem carteira? Pix ou entrega
        </p>
        <div className="space-y-2">
          {fallbackOptions.map((option) => (
            <label
              key={option.value}
              className="flex items-start gap-2 p-3 border rounded-lg cursor-pointer hover:bg-gray-50"
            >
              <input
                type="radio"
                className="mt-1"
                checked={paymentMethod === option.value}
                onChange={() => {
                  userPickedPay.current = true;
                  setPaymentMethod(option.value);
                }}
              />
              <div className="min-w-0">
                <span className="font-bold text-sm flex items-center gap-2 flex-wrap">
                  {option.title}
                </span>
                <span className="text-xs text-gray-500 block">{option.description}</span>
              </div>
            </label>
          ))}
        </div>

        {paymentMethod === "card" ? (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {(
              [
                ["credit", "Crédito"],
                ["debit", "Débito"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setMachineType(value)}
                className={`text-xs font-bold rounded-lg border py-2 ${
                  machineType === value ? "bg-slate-900 text-white border-slate-900" : "bg-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        {onlinePay ? (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <label className="block text-xs font-bold text-gray-700">
              E-mail {paymentMethod === "picpay" ? "" : "*"}
              <input
                type="email"
                required={paymentMethod !== "picpay"}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="voce@email.com"
                className="mt-1 w-full border rounded-lg p-2 text-sm"
              />
            </label>
            <label className="block text-xs font-bold text-gray-700">
              CPF *
              <input
                value={cpf}
                onChange={(event) => setCpf(formatCpf(event.target.value))}
                placeholder="000.000.000-00"
                inputMode="numeric"
                className="mt-1 w-full border rounded-lg p-2 text-sm"
              />
            </label>
          </div>
        ) : null}

        {paymentMethod === "pix" ? (
          <div className="mt-3 space-y-3">
            {mpEnabled ? (
              <p className="text-sm text-slate-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                Ao enviar, geramos o QR Code e o Pix copia e cola. Paga no app
                do seu banco. A cozinha só recebe depois que o pagamento cair.
              </p>
            ) : (
              <>
                {pixPreview ? <PixBlock payload={pixPreview} amount={total} /> : null}
                <p className="text-sm text-slate-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Depois de pagar, envie o comprovante no WhatsApp da loja.
                </p>
                <StoreWhatsAppButton store={store} message={customerPixReceiptMessage(store)}>
                  Enviar comprovante no WhatsApp
                </StoreWhatsAppButton>
              </>
            )}
          </div>
        ) : paymentMethod === "picpay" ? (
          <div className="mt-3 space-y-3">
            {picpayReady ? (
              <p className="text-sm text-slate-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                Ao enviar o pedido, o PicPay abre com o valor. Quando o pagamento cair, a
                loja vê a confirmação sozinha.
              </p>
            ) : (
              <>
                {store.picpay_user ? <PicPayBlock user={store.picpay_user} amount={total} /> : null}
                <p className="text-sm text-slate-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Depois de pagar no PicPay, envie o comprovante no WhatsApp da loja.
                </p>
                <StoreWhatsAppButton
                  store={store}
                  message={customerPicPayReceiptMessage(store)}
                >
                  Enviar comprovante no WhatsApp
                </StoreWhatsAppButton>
              </>
            )}
          </div>
        ) : paymentMethod === "card_online" ? null : (
          <p className="mt-3 text-sm text-slate-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            O pedido entra na cozinha como <strong>Aguardando pagamento na entrega</strong>.
          </p>
        )}
        {paymentMethod === "cash" ? (
          <label className="block text-xs font-bold text-gray-700 mt-3">
            Precisa de troco para quanto? (opcional)
            <input
              value={changeFor}
              onChange={(event) => setChangeFor(event.target.value)}
              placeholder="Ex: 50,00"
              className="mt-1 w-full border rounded-lg p-2 text-sm"
            />
          </label>
        ) : null}
        <label className="block text-xs font-bold text-gray-700 mt-3">
          Cupom
          <input
            value={couponCode}
            onChange={(event) => setCouponCode(event.target.value.toUpperCase())}
            placeholder="Ex: BERTIOGA10"
            className="mt-1 w-full border rounded-lg p-2 text-sm"
          />
        </label>
        {couponError ? <p className="text-xs text-red-600 font-bold mt-1">{couponError}</p> : null}
        {couponResult.discount > 0 ? (
          <p className="text-xs text-emerald-700 font-bold mt-1">
            Cupom aplicado: −{formatCurrency(couponResult.discount)}
          </p>
        ) : null}
        {loyaltyOff > 0 ? (
          <p className="text-xs text-emerald-700 font-bold mt-1">
            Desconto do selo: −{formatCurrency(loyaltyOff)}
          </p>
        ) : null}
        <label className="block text-xs font-bold text-gray-700 mt-3">
          Observação geral do pedido
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className="mt-1 w-full border rounded-lg p-2 text-sm"
            rows={2}
          />
        </label>
      </section>

      <FieldNotice message={error} />

      <section className="bg-slate-900 text-white p-5 rounded-xl space-y-2">
        <div className="flex justify-between text-sm">
          <span>Subtotal:</span>
          <span>{formatCurrency(subtotal)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span>Taxa de Entrega:</span>
          <span>{formatCurrency(baseFee)}</span>
        </div>
        {extraFee > 0 ? (
          <div className="flex justify-between text-sm text-amber-200">
            <span>
              Taxa extra
              {extras.sunday > 0 ? " domingo" : ""}
              {extras.night > 0 ? " noturna" : ""}:
            </span>
            <span>{formatCurrency(extraFee)}</span>
          </div>
        ) : null}
        {couponResult.discount > 0 ? (
          <div className="flex justify-between text-sm text-emerald-200">
            <span>Cupom:</span>
            <span>−{formatCurrency(couponResult.discount)}</span>
          </div>
        ) : null}
        {loyaltyOff > 0 ? (
          <div className="flex justify-between text-sm text-emerald-200">
            <span>Selo:</span>
            <span>−{formatCurrency(loyaltyOff)}</span>
          </div>
        ) : null}
        <div
          className="flex justify-between text-lg font-black border-t border-slate-700 pt-2"
          style={{ color: store.primary_color }}
        >
          <span>Total:</span>
          <span>{formatCurrency(total)}</span>
        </div>
        <label className="flex items-start gap-2 text-[11px] text-slate-300 mt-3">
          <input
            type="checkbox"
            checked={privacyOk}
            onChange={(event) => setPrivacyOk(event.target.checked)}
            className="mt-0.5"
          />
          <span>
            Autorizo o uso do meu nome, WhatsApp e endereço só para este pedido.{" "}
            <Link href="/privacidade" className="underline">
              Privacidade
            </Link>
          </span>
        </label>
        <button
          type="submit"
          disabled={
            submitting ||
            !privacyOk ||
            Boolean(cardOrder) ||
            (!open && !scheduledFor)
          }
          className="w-full font-black py-3 rounded-xl mt-4 text-center text-base hover:opacity-90 disabled:opacity-60"
          style={{ backgroundColor: store.primary_color, color: ink }}
        >
          {cardOrder
            ? "Pague acima"
            : scheduledFor
              ? paymentMethod === "pix"
                ? "Gerar Pix e agendar pedido"
                : paymentMethod === "card_online"
                  ? hasGooglePay
                    ? "Continuar no Google Pay"
                    : hasApplePay
                      ? "Continuar no Apple Pay"
                      : "Continuar no Mercado Pago"
                  : paymentMethod === "picpay"
                    ? "Pagar no PicPay e agendar"
                    : "Agendar pedido"
              : paymentMethod === "pix"
                ? "Gerar Pix e enviar pedido"
                : paymentMethod === "card_online"
                  ? hasGooglePay
                    ? "Continuar no Google Pay"
                    : hasApplePay
                      ? "Continuar no Apple Pay"
                      : "Continuar no Mercado Pago"
                  : paymentMethod === "picpay"
                    ? "Pagar no PicPay e enviar"
                    : "Enviar pedido para a loja"}
        </button>
      </section>
    </form>
  );
}
