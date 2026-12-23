"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { eraseOrdersByPhone, getOrdersByPhone, getStoreCatalog } from "@/lib/demo-db";
import { buildLoyaltyProfile } from "@/lib/loyalty";
import { LoyaltyBadge } from "./LoyaltyBadge";
import { formatCurrency, formatDateTime, formatPhone, orderNumberLabel, orderStatusLabel, phoneIsComplete } from "@/lib/format";
import { patchCustomerProfile, readCustomerProfile } from "@/lib/customer-profile";
import { confirmedOrders } from "@/lib/order-ready";
import { pullOrdersByPhone } from "@/lib/orders-sync";
import { saveCheckoutDraft } from "@/lib/checkout-draft";
import type { OrderWithDetails } from "@/lib/types";

export function CustomerHistory({ storeSlug }: { storeSlug: string }) {
  const router = useRouter();
  const { replaceItems } = useCart();
  const catalog = getStoreCatalog(storeSlug);
  const [phone, setPhone] = useState(() => {
    const saved = readCustomerProfile().phone;
    return saved ? formatPhone(saved) : "";
  });
  const [searched, setSearched] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!catalog || !phoneIsComplete(phone)) return;
    void pullOrdersByPhone(catalog.store.id, phone).then(() => setSearched(phone));
    // Prefills e busca o histórico deste aparelho uma vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog?.store.id]);

  const orders = useMemo(
    () =>
      catalog && searched ? confirmedOrders(getOrdersByPhone(catalog.store.id, searched)) : [],
    [catalog, searched, notice],
  );

  async function onSearch(event: FormEvent) {
    event.preventDefault();
    if (!phoneIsComplete(phone)) {
      setNotice("Informe o WhatsApp com DDD e 9 dígitos.");
      return;
    }
    setNotice(null);
    if (catalog) await pullOrdersByPhone(catalog.store.id, phone);
    setSearched(phone);
    patchCustomerProfile({ phone });
  }

  async function erase() {
    if (!catalog || !searched) return;
    const ok = window.confirm("Apagar o histórico deste WhatsApp nesta loja?");
    if (!ok) return;
    await fetch("/api/privacy/erase", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storeId: catalog.store.id, phone: searched }),
    });
    const removed = eraseOrdersByPhone(catalog.store.id, searched);
    setNotice(`Apagamos ${removed} pedido(s) deste WhatsApp.`);
  }

  function reorder(order: OrderWithDetails) {
    replaceItems(
      order.items.map((item) => ({
        productId: item.product_id,
        name: item.product_name,
        quantity: item.quantity,
        unitPrice: item.unit_price,
        observation: item.observation ?? "",
        optionsSelected: item.options_selected_json,
      })),
    );
    patchCustomerProfile({ name: order.customer_name, phone: order.customer_phone });
    saveCheckoutDraft(storeSlug, {
      name: order.customer_name,
      phone: order.customer_phone,
      orderType: order.order_type,
      neighborhoodId: null,
      street: "",
      number: "",
      complement: "",
    });
    router.push(`/${storeSlug}/checkout`);
  }

  if (!catalog) return <p className="p-6">Loja não encontrada.</p>;

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-4">
      <Link href={`/${storeSlug}`} className="text-xs font-bold text-gray-600">
        ← Voltar ao cardápio
      </Link>
      <h1 className="text-2xl font-black">Meus pedidos</h1>
      <form onSubmit={onSearch} className="bg-white border rounded-xl p-4 flex gap-2">
        <input
          value={phone}
          onChange={(event) => setPhone(formatPhone(event.target.value))}
          placeholder="(13) 99999-0000"
          className="flex-1 border rounded-lg p-2 text-sm"
        />
        <button className="bg-slate-900 text-white text-xs font-bold px-4 rounded-lg">
          Buscar
        </button>
      </form>
      {notice ? (
        <p
          className={`text-xs font-bold ${
            notice.includes("9 dígitos") ? "text-amber-700" : "text-emerald-700"
          }`}
        >
          {notice}
        </p>
      ) : null}
      {searched && orders.length === 0 ? (
        <p className="text-sm text-gray-500">Nenhum pedido encontrado neste WhatsApp.</p>
      ) : null}
      {searched && catalog ? (
        <div className="flex flex-wrap items-center gap-2">
          <LoyaltyBadge
            profile={buildLoyaltyProfile(orders, searched, catalog.store.loyalty)}
            store={catalog.store}
          />
          {orders.length > 0 ? (
            <button type="button" onClick={() => void erase()} className="text-xs font-bold text-red-700">
              Apagar meus dados desta loja
            </button>
          ) : null}
        </div>
      ) : null}
      {orders.map((order) => (
        <article key={order.id} className="bg-white border rounded-xl p-4 space-y-2">
          <div className="flex justify-between text-sm">
            <span className="font-mono font-bold">#{orderNumberLabel(order)}</span>
            <span className="text-gray-500">{formatDateTime(order.created_at)}</span>
          </div>
          <div
            className={`text-xs font-bold ${
              order.status === "cancelled" ? "text-red-700" : "text-slate-600"
            }`}
          >
            {orderStatusLabel(order.status, order.order_type)}
            {order.status === "cancelled" && order.cancel_reason
              ? ` · ${order.cancel_reason}`
              : ""}
          </div>
          <div className="text-sm">
            {order.items.map((item) => (
              <div key={item.id}>
                {item.quantity}x {item.product_name}
              </div>
            ))}
          </div>
          {order.address ? (
            <div className="text-xs text-gray-500">{order.address}</div>
          ) : (
            <div className="text-xs text-gray-500">Retirada na loja</div>
          )}
          <div className="flex justify-between items-center gap-3">
            <span className="font-bold">{formatCurrency(order.total_amount)}</span>
            <div className="flex gap-3">
              <Link
                href={`/${storeSlug}/status/${order.id}`}
                className="text-xs font-bold underline"
              >
                Ver pedido
              </Link>
              <button
                type="button"
                onClick={() => reorder(order)}
                className="text-xs font-bold underline"
              >
                Pedir de novo
              </button>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
