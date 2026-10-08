"use client";

import { useEffect, useState } from "react";
import { patchStore } from "@/lib/demo-db";
import {
  LOYALTY_TIER_META,
  defaultLoyaltySettings,
  normalizeLoyaltySettings,
} from "@/lib/loyalty";
import type { LoyaltyDiscount, LoyaltySettings, LoyaltyTier, Store } from "@/lib/types";
import { useSavedFlash } from "@/components/admin/auto-save";
import { SuccessNotice } from "@/components/ui/Notice";

function emptyRow(tier: LoyaltyTier): LoyaltyDiscount {
  const fallback = defaultLoyaltySettings()[tier];
  return { ...fallback };
}

export function LoyaltySettingsTab({ store }: { store: Store }) {
  const [settings, setSettings] = useState<LoyaltySettings>(
    () => normalizeLoyaltySettings(store.loyalty),
  );
  const { saved, flash } = useSavedFlash();

  useEffect(() => {
    setSettings(normalizeLoyaltySettings(store.loyalty));
  }, [store.id, store.loyalty]);

  function update(tier: LoyaltyTier, patch: Partial<LoyaltyDiscount>) {
    setSettings((current) => ({
      ...current,
      [tier]: { ...(current[tier] ?? emptyRow(tier)), ...patch },
    }));
  }

  function save() {
    patchStore(store.id, { loyalty: normalizeLoyaltySettings(settings) });
    flash();
  }

  return (
    <div className="bg-white border rounded-2xl p-4 space-y-4">
      <div>
        <h2 className="font-black text-lg">Programa de selos</h2>
        <p className="text-sm text-gray-500 mt-1">
          O cliente é o WhatsApp. A contagem vale por 1 ano a partir do primeiro
          pedido. Você liga ou desliga o programa e define quantos pedidos cada
          selo pede.
        </p>
      </div>
      <label className="flex items-start gap-2 text-sm font-bold">
        <input
          type="checkbox"
          className="mt-1"
          checked={settings.enabled}
          onChange={(event) =>
            setSettings((current) => ({ ...current, enabled: event.target.checked }))
          }
        />
        <span>
          Programa de selos ligado
          <span className="block text-xs font-normal text-gray-500 mt-0.5">
            Se desligar, o cliente não vê selo nem desconto. A cozinha continua
            vendo quantos pedidos aquele WhatsApp já fez.
          </span>
        </span>
      </label>
      <div className={settings.enabled ? "space-y-3" : "space-y-3 opacity-50"}>
        {LOYALTY_TIER_META.map((tier) => {
          const row = settings[tier.id] ?? emptyRow(tier.id);
          return (
            <div key={tier.id} className="border rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-black px-2 py-1 rounded-full ${tier.tone}`}>
                  {tier.label}
                </span>
                <label className="text-xs font-bold flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={row.active}
                    disabled={!settings.enabled}
                    onChange={(event) => update(tier.id, { active: event.target.checked })}
                  />
                  Desconto ativo
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="text-xs font-bold text-gray-600">
                  Pedidos para alcançar
                  <input
                    type="number"
                    min={1}
                    max={999}
                    step={1}
                    disabled={!settings.enabled}
                    value={row.min_orders}
                    onChange={(event) =>
                      update(tier.id, { min_orders: Number(event.target.value) })
                    }
                    className="mt-1 w-full border rounded-lg p-2 font-normal"
                  />
                </label>
                <label className="text-xs font-bold text-gray-600">
                  Tipo
                  <select
                    value={row.type}
                    disabled={!settings.enabled}
                    onChange={(event) =>
                      update(tier.id, {
                        type: event.target.value === "fixed" ? "fixed" : "percent",
                      })
                    }
                    className="mt-1 w-full border rounded-lg p-2 font-normal"
                  >
                    <option value="percent">Porcentagem</option>
                    <option value="fixed">Valor fixo (R$)</option>
                  </select>
                </label>
                <label className="text-xs font-bold text-gray-600">
                  {row.type === "percent" ? "Porcentagem" : "Valor"}
                  <input
                    type="number"
                    min={0}
                    step={row.type === "percent" ? 1 : 0.5}
                    disabled={!settings.enabled}
                    value={row.value}
                    onChange={(event) => update(tier.id, { value: Number(event.target.value) })}
                    className="mt-1 w-full border rounded-lg p-2 font-normal"
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onClick={save}
        className="bg-slate-900 text-white text-sm font-bold px-4 py-2.5 rounded-xl"
      >
        Salvar programa de selos
      </button>
      <SuccessNotice message={saved ? "Programa de selos salvo." : null} />
    </div>
  );
}
