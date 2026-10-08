"use client";

import { useEffect, useRef, useState } from "react";
import {
  loyaltyDiscountLabel,
  loyaltyTierMeta,
  loyaltyTiersByMin,
  storeLoyaltySettings,
  type LoyaltyProfile,
} from "@/lib/loyalty";
import type { Store } from "@/lib/types";

export function LoyaltyBadge({
  profile,
  store,
  appearance,
}: {
  profile: LoyaltyProfile;
  store: Pick<Store, "loyalty">;
  appearance?: { night?: boolean };
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const settings = storeLoyaltySettings(store);
  const meta = loyaltyTierMeta(profile.tier);
  const night = Boolean(appearance?.night);
  const tiers = loyaltyTiersByMin(settings);

  if (!settings.enabled) return null;

  useEffect(() => {
    if (!open) return;
    const onDoc = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const label = meta
    ? `Selo ${meta.label}`
    : profile.yearOrders > 0
      ? `${profile.yearOrders} pedido${profile.yearOrders === 1 ? "" : "s"} no ano`
      : "Cliente novo neste WhatsApp";

  return (
    <div ref={box} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={`text-[11px] font-black px-2.5 py-1 rounded-full ${
          meta
            ? meta.tone
            : night
              ? "bg-zinc-800 text-zinc-100"
              : "bg-slate-100 text-slate-700"
        }`}
      >
        {label}
      </button>
      {open ? (
        <div
          className={`absolute z-40 mt-2 w-72 rounded-2xl p-3 shadow-xl text-left ${
            night ? "bg-zinc-900 text-zinc-100 border border-zinc-700" : "bg-white border"
          }`}
        >
          <p className="font-black text-sm">Selos da loja</p>
          <p className={`text-xs mt-1 ${night ? "text-zinc-400" : "text-gray-500"}`}>
            O cliente é o WhatsApp, não o nome. A contagem começa no primeiro
            pedido e vale por 1 ano. Depois o ano recomeça.
          </p>
          <p className="text-xs font-bold mt-2">
            Neste ano: {profile.yearOrders} pedido{profile.yearOrders === 1 ? "" : "s"}
            {profile.totalOrders !== profile.yearOrders
              ? ` · ${profile.totalOrders} no total`
              : ""}
          </p>
          <ul className="mt-2 space-y-1.5">
            {tiers.map((tier) => (
              <li
                key={tier.id}
                className={`text-xs rounded-lg px-2 py-1.5 ${
                  profile.tier === tier.id
                    ? night
                      ? "bg-zinc-800"
                      : "bg-slate-50"
                    : ""
                }`}
              >
                <span className={`font-black px-1.5 py-0.5 rounded ${tier.tone}`}>
                  {tier.label}
                </span>{" "}
                a partir de {tier.min} pedido{tier.min === 1 ? "" : "s"} ·{" "}
                {loyaltyDiscountLabel(settings[tier.id])}
              </li>
            ))}
          </ul>
          {profile.nextTier ? (
            <p className="text-xs font-bold mt-2">
              Faltam {profile.ordersToNext} pedido
              {profile.ordersToNext === 1 ? "" : "s"} para{" "}
              {loyaltyTierMeta(profile.nextTier)?.label}.
            </p>
          ) : profile.tier === "diamond" ? (
            <p className="text-xs font-bold mt-2">Você já está no topo: Diamante.</p>
          ) : (
            <p className="text-xs font-bold mt-2">
              Faça {profile.ordersToNext} pedido{profile.ordersToNext === 1 ? "" : "s"} neste
              ano para ganhar o selo Prata.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
