"use client";

import { FormEvent, useState } from "react";
import {
  patchStore,
  removeNeighborhood,
  saveNeighborhood,
} from "@/lib/demo-db";
import type { StoreCatalog } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { SuccessNotice } from "@/components/ui/Notice";
import { useSavedFlash } from "@/components/admin/auto-save";
import { UnsavedBar } from "@/components/admin/UnsavedBar";
import { writeStoreDraft } from "@/lib/admin-draft";

export function DeliveryFeesEditor({ catalog }: { catalog: StoreCatalog }) {
  const [name, setName] = useState("");
  const [fee, setFee] = useState("");
  const [minutes, setMinutes] = useState("20");
  const [sundayFee, setSundayFee] = useState(String(catalog.store.extra_sunday_fee ?? 0));
  const [nightFee, setNightFee] = useState(String(catalog.store.extra_night_fee ?? 0));
  const [nightStarts, setNightStarts] = useState(catalog.store.night_starts_at ?? "22:00");
  const { saved, flash } = useSavedFlash();
  const [dirty, setDirty] = useState(false);

  function add(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    saveNeighborhood({
      id: crypto.randomUUID(),
      store_id: catalog.store.id,
      name: name.trim(),
      delivery_fee: Number(fee.replace(",", ".")) || 0,
      delivery_minutes: Math.min(120, Math.max(5, Number(minutes) || 20)),
    });
    setName("");
    setFee("");
    setMinutes("20");
  }

  function rememberExtras() {
    writeStoreDraft(catalog.store.id, {
      extra_sunday_fee: Number(sundayFee.replace(",", ".")) || 0,
      extra_night_fee: Number(nightFee.replace(",", ".")) || 0,
      night_starts_at: nightStarts.trim() || "22:00",
    });
    setDirty(true);
  }

  function saveExtras() {
    patchStore(catalog.store.id, {
      extra_sunday_fee: Number(sundayFee.replace(",", ".")) || 0,
      extra_night_fee: Number(nightFee.replace(",", ".")) || 0,
      night_starts_at: nightStarts.trim() || "22:00",
    });
    setDirty(false);
    flash();
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <p className="text-xs font-bold">Taxas extras da entrega</p>
        <UnsavedBar dirty={dirty} onSave={saveExtras} />
        <div className="grid sm:grid-cols-3 gap-2">
          <label className="block text-xs font-bold text-slate-600">
            Domingo
            <input
              value={sundayFee}
              onChange={(event) => {
                setSundayFee(event.target.value);
                setDirty(true);
              }}
              onBlur={rememberExtras}
              className="mt-1 w-full border rounded-lg p-2 text-sm font-normal"
            />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Noturna
            <input
              value={nightFee}
              onChange={(event) => {
                setNightFee(event.target.value);
                setDirty(true);
              }}
              onBlur={rememberExtras}
              className="mt-1 w-full border rounded-lg p-2 text-sm font-normal"
            />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Noite a partir de
            <input
              value={nightStarts}
              onChange={(event) => {
                setNightStarts(event.target.value);
                setDirty(true);
              }}
              onBlur={rememberExtras}
              placeholder="22:00"
              className="mt-1 w-full border rounded-lg p-2 text-sm font-normal"
            />
          </label>
        </div>
        <SuccessNotice message={saved ? "Taxas extras publicadas." : null} />
        <button
          type="button"
          onClick={saveExtras}
          className="bg-slate-900 text-white text-xs font-bold px-3 py-2 rounded-lg"
        >
          Salvar taxas extras
        </button>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-bold">Bairro · taxa · tempo de entrega</p>
        <p className="text-[11px] text-gray-500">
          O tempo de entrega entra no cronômetro da cozinha e na previsão que o
          cliente vê (somado ao preparo da loja).
        </p>
        <form onSubmit={add} className="flex gap-2 flex-wrap">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Bairro"
            className="flex-1 min-w-40 border rounded-lg p-2 text-sm"
          />
          <input
            value={fee}
            onChange={(event) => setFee(event.target.value)}
            placeholder="Taxa R$"
            className="w-24 border rounded-lg p-2 text-sm"
          />
          <input
            value={minutes}
            onChange={(event) => setMinutes(event.target.value)}
            placeholder="Min"
            inputMode="numeric"
            className="w-20 border rounded-lg p-2 text-sm"
            title="Minutos de entrega"
          />
          <button className="bg-slate-900 text-white text-xs font-bold px-3 rounded-lg">
            Adicionar
          </button>
        </form>
        {catalog.neighborhoods.length === 0 ? (
          <p className="text-xs text-gray-500">Nenhum bairro ainda.</p>
        ) : null}
        {catalog.neighborhoods.map((neighborhood) => (
          <NeighborhoodFeeRow key={neighborhood.id} neighborhood={neighborhood} />
        ))}
      </div>
    </div>
  );
}

function NeighborhoodFeeRow({
  neighborhood,
}: {
  neighborhood: StoreCatalog["neighborhoods"][number];
}) {
  const [localName, setLocalName] = useState(neighborhood.name);
  const [localFee, setLocalFee] = useState(String(neighborhood.delivery_fee));
  const [localMinutes, setLocalMinutes] = useState(
    String(neighborhood.delivery_minutes ?? 20),
  );

  function persist(next?: {
    name?: string;
    fee?: string;
    minutes?: string;
  }) {
    const nameValue = (next?.name ?? localName).trim() || neighborhood.name;
    const feeValue = Number((next?.fee ?? localFee).replace(",", ".")) || 0;
    const minutesValue = Math.min(
      120,
      Math.max(5, Number(next?.minutes ?? localMinutes) || 20),
    );
    saveNeighborhood({
      ...neighborhood,
      name: nameValue,
      delivery_fee: feeValue,
      delivery_minutes: minutesValue,
    });
  }

  return (
    <div className="bg-white border rounded-xl p-3 flex flex-wrap items-center gap-2">
      <input
        value={localName}
        onChange={(event) => setLocalName(event.target.value)}
        onBlur={() => persist()}
        className="flex-1 min-w-32 border rounded-lg p-2 text-sm"
      />
      <input
        value={localFee}
        onChange={(event) => setLocalFee(event.target.value)}
        onBlur={() => persist()}
        className="w-24 border rounded-lg p-2 text-sm"
        title="Taxa"
      />
      <label className="flex items-center gap-1 text-[11px] text-gray-500">
        <input
          value={localMinutes}
          onChange={(event) => setLocalMinutes(event.target.value)}
          onBlur={() => persist()}
          className="w-16 border rounded-lg p-2 text-sm text-slate-900"
          title="Minutos de entrega"
        />
        min
      </label>
      <span className="text-[11px] text-gray-500 w-16">
        {formatCurrency(Number(localFee.replace(",", ".")) || 0)}
      </span>
      <button
        type="button"
        className="text-red-600 text-xs font-bold"
        onClick={() => {
          if (window.confirm(`Remover ${neighborhood.name}?`)) {
            removeNeighborhood(neighborhood.id);
          }
        }}
      >
        Remover
      </button>
    </div>
  );
}
