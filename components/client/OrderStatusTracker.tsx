"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Clock } from "lucide-react";
import {
  getOrderById,
  getOrdersByStore,
  getStoreBySlug,
  mergeRemoteOrders,
  subscribeDemoDb,
} from "@/lib/demo-db";
import { buildLoyaltyProfile } from "@/lib/loyalty";
import { LoyaltyBadge } from "./LoyaltyBadge";
import { pullOrderById } from "@/lib/orders-sync";
import { MapPreview } from "@/components/ui/MapPreview";
import { fullDeliveryAddress } from "@/lib/maps";
import { buildPixCopyPaste } from "@/lib/pix";
import {
  formatCurrency,
  ORDER_STATUS_FLOW,
  orderIsCancelled,
  orderNumberLabel,
  orderStatusLabel,
  paymentLine,
} from "@/lib/format";
import type { OrderStatus, OrderWithDetails, Store } from "@/lib/types";
import { PixBlock } from "./PixBlock";
import { PicPayBlock } from "./PicPayBlock";
import {
  customerContactStoreMessage,
  customerPicPayReceiptMessage,
  customerPixReceiptMessage,
  customerTalkAboutOrderMessage,
} from "@/lib/dispatch";
import { StoreWhatsAppButton } from "./StoreWhatsAppButton";
import { ClosedStoreNotice } from "./ClosedStoreNotice";
import { ReviewForm } from "./ReviewForm";
import { storeAvailability } from "@/lib/store-hours";
import { customerEtaCopy } from "@/lib/order-eta";

const MercadoPagoPaySheet = dynamic(
  () => import("./MercadoPagoPaySheet").then((mod) => mod.MercadoPagoPaySheet),
  { ssr: false },
);
const MercadoPagoAppFallback = dynamic(
  () => import("./MercadoPagoCardBrick").then((mod) => mod.MercadoPagoAppFallback),
  { ssr: false },
);

export function OrderStatusTracker({
  storeSlug,
  orderId,
}: {
  storeSlug: string;
  orderId: string;
}) {
  const [order, setOrder] = useState<OrderWithDetails | null>(null);
  const [store, setStore] = useState<Store | null>(null);
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const load = () => {
      setOrder(getOrderById(orderId));
      setStore(getStoreBySlug(storeSlug));
      setReady(true);
    };
    load();
    void pullOrderById(orderId).then((remote) => {
      if (remote) setOrder(remote);
    });
    const timer = window.setInterval(() => {
      void pullOrderById(orderId).then((remote) => {
        if (remote) setOrder(getOrderById(orderId) ?? remote);
      });
      void fetch(`/api/payments/status?orderId=${encodeURIComponent(orderId)}`)
        .then((response) => response.json())
        .then((data: { order?: OrderWithDetails }) => {
          if (data.order) {
            mergeRemoteOrders([data.order]);
            setOrder(getOrderById(orderId) ?? data.order);
          }
        })
        .catch(() => undefined);
    }, 4000);
    const unsub = subscribeDemoDb(load);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, [orderId, storeSlug]);

  if (!ready) {
    return (
      <div className="max-w-4xl mx-auto p-6 bg-white rounded-2xl text-center">
        Carregando pedido...
      </div>
    );
  }

  const storeClosed = !store || !storeAvailability(store).receiving;

  if (!order) {
    if (storeClosed) {
      return <ClosedStoreNotice store={store} storeSlug={storeSlug} />;
    }
    return (
      <div className="max-w-4xl mx-auto p-6 bg-white rounded-2xl text-center">
        Pedido não encontrado.
      </div>
    );
  }

  if (!store) {
    return <ClosedStoreNotice store={null} storeSlug={storeSlug} />;
  }

  const pixCode =
    order.payment_method === "pix"
      ? order.mp_qr_code ||
        (store.pix_key
          ? buildPixCopyPaste({
              pixKey: store.pix_key,
              merchantName: store.name,
              amount: order.total_amount,
              txid: order.id.replace(/[^A-Za-z0-9]/g, "").slice(0, 20),
            })
          : "")
      : "";

  const currentIndex = ORDER_STATUS_FLOW.indexOf(order.status);
  const cancelled = orderIsCancelled(order.status);
  const waitingOnlinePay =
    !cancelled &&
    (order.payment_method === "pix" ||
      order.payment_method === "card_online" ||
      order.payment_method === "picpay") &&
    order.payment_status !== "paid";

  return (
    <div className="max-w-4xl mx-auto p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="bg-white p-6 rounded-2xl border text-center space-y-6">
        <div
          className="inline-block p-3 rounded-full"
          style={{ backgroundColor: `${store.primary_color}22`, color: store.primary_color }}
        >
          <Clock className="size-10" />
        </div>
        {storeClosed ? (
          <div className="rounded-xl bg-red-600 text-white px-4 py-3 text-left">
            <p className="font-black text-sm uppercase">Loja fechada</p>
            <p className="text-sm text-white/90 mt-0.5">
              {storeAvailability(store).reason || "A loja está fechada no momento."}
            </p>
          </div>
        ) : null}

        <div>
          <h2 className="text-2xl font-black">Acompanhe meu pedido</h2>
          <div className="mt-2 flex justify-center">
            <LoyaltyBadge
              profile={buildLoyaltyProfile(getOrdersByStore(store.id), order.customer_phone, store.loyalty)}
              store={store}
            />
          </div>
          <p className="text-sm text-gray-500 mt-1">
            Pedido{" "}
            <span className="font-mono font-bold text-slate-900">
              #{orderNumberLabel(order)}
            </span>
          </p>
        </div>

        {cancelled ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-left">
            <p className="text-sm font-black text-red-800">Pedido cancelado</p>
            <p className="text-xs text-red-700 mt-1">
              {order.cancel_reason
                ? `Motivo: ${order.cancel_reason}. Este pedido não será preparado nem entregue.`
                : "A loja cancelou este pedido. Ele não será preparado nem entregue."}
            </p>
          </div>
        ) : !waitingOnlinePay ? (
          <CustomerEtaBanner store={store} order={order} now={now} />
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left">
            <p className="text-sm font-black text-amber-950">
              A previsão de chegada começa depois do pagamento
            </p>
            <p className="text-xs text-amber-900/80 mt-1">
              Assim que o pagamento for confirmado, mostramos o tempo aproximado
              de preparo e entrega.
            </p>
          </div>
        )}

        <div className="text-left border rounded-xl p-4 space-y-2">
          <div className="font-bold text-sm text-gray-700">O que foi pedido</div>
          {order.items.map((item) => (
            <div key={item.id} className="text-sm">
              <div className="flex justify-between gap-2">
                <span>
                  {item.quantity}x {item.product_name}
                </span>
                <span className="font-bold">
                  {formatCurrency(item.unit_price * item.quantity)}
                </span>
              </div>
              {item.options_selected_json.length > 0 ? (
                <div className="text-xs text-gray-500">
                  {item.options_selected_json.map((option) => option.name).join(", ")}
                </div>
              ) : null}
              {item.observation ? (
                <div className="text-xs text-amber-700">Obs: {item.observation}</div>
              ) : null}
            </div>
          ))}
          {order.notes ? (
            <div className="text-xs bg-amber-50 text-amber-900 rounded-lg p-2">
              Pedido: {order.notes}
            </div>
          ) : null}
          <div className="flex justify-between border-t pt-2 font-black text-sm">
            <span>Total</span>
            <span>{formatCurrency(order.total_amount)}</span>
          </div>
        </div>

        {order.order_type === "delivery" && order.address ? (
          <div className="text-left">
            <p className="text-sm font-bold mb-2">{order.address}</p>
            <MapPreview query={fullDeliveryAddress(order.address, order.neighborhood?.name)} />
          </div>
        ) : (
          <p className="text-sm text-gray-600">Retirada na loja</p>
        )}

        {pixCode ? (
          <div className="space-y-3 text-left">
            <PixBlock
              payload={pixCode}
              amount={order.total_amount}
              qrBase64={order.mp_qr_base64}
              ticketUrl={order.mp_ticket_url}
            />
            {order.payment_status === "paid" ? (
              <p className="text-sm font-black text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                Pix confirmado. A loja já viu o pagamento.
              </p>
            ) : (
              <>
                <p className="text-sm text-slate-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {order.mp_payment_id
                    ? "Pague pelo QR, copia e cola ou abra no app do banco. A confirmação aparece aqui sozinha."
                    : "Pague no app do seu banco e envie o comprovante no WhatsApp da loja."}
                </p>
                {order.mp_payment_id ? null : (
                  <StoreWhatsAppButton
                    store={store}
                    message={customerPixReceiptMessage(store, order)}
                  >
                    Enviar comprovante no WhatsApp
                  </StoreWhatsAppButton>
                )}
              </>
            )}
            <StoreWhatsAppButton
              store={store}
              message={customerTalkAboutOrderMessage(store, order)}
              tone="secondary"
            >
              Falar sobre meu pedido
            </StoreWhatsAppButton>
          </div>
        ) : order.payment_method === "card_online" ? (
          <CardOnlineStatus order={order} store={store} storeSlug={storeSlug} />
        ) : order.payment_method === "picpay" ? (
          <div className="space-y-3 text-left">
            {order.payment_status === "paid" ? (
              <p className="text-sm font-black text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                Pagamento PicPay confirmado.
              </p>
            ) : (
              <>
                <PicPayBlock
                  user={store.picpay_user}
                  amount={order.total_amount}
                  paymentUrl={order.picpay_payment_url}
                  qr={order.picpay_qr}
                />
                {order.payment_status === "expired" ? (
                  <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    O pagamento expirou. Fale com a loja para gerar de novo.
                  </p>
                ) : (
                  <p className="text-sm text-slate-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    {order.picpay_payment_url
                      ? "Pague no PicPay. A confirmação aparece aqui sozinha."
                      : "Depois de pagar no PicPay, envie o comprovante no WhatsApp da loja."}
                  </p>
                )}
              </>
            )}
            {order.payment_status === "paid" ? null : (
              <StoreWhatsAppButton
                store={store}
                message={customerPicPayReceiptMessage(store, order)}
              >
                Enviar comprovante no WhatsApp
              </StoreWhatsAppButton>
            )}
            <StoreWhatsAppButton
              store={store}
              message={customerTalkAboutOrderMessage(store, order)}
              tone="secondary"
            >
              Falar sobre meu pedido
            </StoreWhatsAppButton>
          </div>
        ) : (
          <div className="space-y-3">
            {order.payment_status === "awaiting_delivery" ? (
              <p className="text-sm font-bold text-amber-950 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Aguardando pagamento na entrega · {paymentLine(order)}
              </p>
            ) : (
              <p className="text-sm text-gray-600">{paymentLine(order)}</p>
            )}
            <StoreWhatsAppButton
              store={store}
              message={customerContactStoreMessage(store, order)}
            >
              Falar sobre meu pedido
            </StoreWhatsAppButton>
          </div>
        )}

        <div className="space-y-4 pt-4 border-t text-left">
          <div className="font-bold text-sm text-gray-700">Status em Tempo Real:</div>
          {cancelled ? (
            <div className="flex items-center gap-3 font-bold text-red-700">
              <div className="w-4 h-4 rounded-full bg-red-500" />
              Cancelado
            </div>
          ) : waitingOnlinePay ? (
            <div className="flex items-center gap-3 font-bold" style={{ color: store.primary_color }}>
              <div
                className="w-4 h-4 rounded-full animate-pulse"
                style={{ backgroundColor: store.primary_color }}
              />
              Aguardando pagamento — a cozinha só recebe depois que pagar
            </div>
          ) : (
            <div className="space-y-3">
              {ORDER_STATUS_FLOW.map((status: OrderStatus, index) => {
                const active = index <= currentIndex;
                const current = index === currentIndex;
                return (
                  <div
                    key={status}
                    className={`flex items-center gap-3 ${
                      current
                        ? "font-bold"
                        : active
                          ? "font-medium text-emerald-700"
                          : "font-medium text-gray-400"
                    }`}
                    style={current ? { color: store.primary_color } : undefined}
                  >
                    <div
                      className={`w-4 h-4 rounded-full ${
                        current
                          ? "animate-pulse"
                          : active
                            ? "bg-emerald-500"
                            : "bg-gray-300"
                      }`}
                      style={current ? { backgroundColor: store.primary_color } : undefined}
                    />
                    {index + 1}. {orderStatusLabel(status, order.order_type)}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <ReviewForm store={store} order={order} />
      </div>
    </div>
  );
}

function CustomerEtaBanner({
  store,
  order,
  now,
}: {
  store: Store;
  order: OrderWithDetails;
  now: number;
}) {
  const copy = customerEtaCopy(store, order, now);
  return (
    <div
      className="rounded-xl border px-4 py-3 text-left"
      style={{
        borderColor: `${store.primary_color}55`,
        backgroundColor: `${store.primary_color}12`,
      }}
    >
      <p className="text-base font-black" style={{ color: store.primary_color }}>
        {copy.title}
      </p>
      <p className="text-xs text-slate-700 mt-1">{copy.detail}</p>
    </div>
  );
}

function CardOnlineStatus({
  order,
  store,
  storeSlug,
}: {
  order: OrderWithDetails;
  store: Store;
  storeSlug: string;
}) {
  const [publicKey, setPublicKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [paymentFailed, setPaymentFailed] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = (params.get("status") || params.get("collection_status") || "").toLowerCase();
    if (
      params.get("pagamento") === "falhou" ||
      status === "rejected" ||
      status === "failure" ||
      status === "cancelled" ||
      status === "canceled"
    ) {
      setPaymentFailed(true);
    }
  }, []);

  useEffect(() => {
    if (order.payment_status === "paid" || order.payment_status === "expired") return;
    void fetch(`/api/payments/config?storeId=${encodeURIComponent(store.id)}`)
      .then((response) => response.json())
      .then((data: { publicKey?: string }) => {
        if (data.publicKey) setPublicKey(data.publicKey);
        else {
          setError(
            "Não deu para abrir o cartão nesta página. Pague no Pix (app do seu banco) ou fale com a loja.",
          );
        }
      })
      .catch(() =>
        setError(
          "Não deu para abrir o cartão nesta página. Pague no Pix (app do seu banco) ou fale com a loja.",
        ),
      );
  }, [order.id, order.payment_status, store.id]);

  if (order.payment_status === "paid") {
    return (
      <p className="text-sm font-black text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
        Cartão confirmado. A loja já viu o pagamento.
      </p>
    );
  }

  if (order.payment_status === "expired") {
    return (
      <div className="space-y-3 text-left">
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          O pagamento não foi aprovado — muitas vezes por falta de dados na carteira digital.
          Faça um pedido novo e escolha Pix ou pagar na entrega.
        </p>
        <Link
          href={`/${storeSlug}/checkout`}
          className="block w-full text-center text-sm font-black py-2.5 rounded-xl border border-red-300 bg-white text-red-900"
        >
          Escolher outra forma de pagamento
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3 text-left">
      {error ? <p className="text-xs font-bold text-red-600">{error}</p> : null}
      {publicKey ? (
        <MercadoPagoPaySheet
          publicKey={publicKey}
          amount={order.total_amount}
          email={order.customer_email || ""}
          orderId={order.id}
          documentNumber={order.customer_document || ""}
          onPaid={(next) => mergeRemoteOrders([next])}
          onError={setError}
          highlightFailure={paymentFailed}
          onChooseOther={() => {
            window.location.assign(`/${storeSlug}/checkout`);
          }}
        />
      ) : !error ? (
        <p className="text-sm text-slate-600">Carregando pagamento...</p>
      ) : (
        <div className="space-y-3">
          <MercadoPagoAppFallback orderId={order.id} />
          <Link
            href={`/${storeSlug}/checkout`}
            className="block w-full text-center text-sm font-black py-2.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-950"
          >
            Escolher outra forma de pagamento
          </Link>
        </div>
      )}
      <StoreWhatsAppButton
        store={store}
        message={customerTalkAboutOrderMessage(store, order)}
        tone="secondary"
      >
        Falar sobre meu pedido
      </StoreWhatsAppButton>
    </div>
  );
}
