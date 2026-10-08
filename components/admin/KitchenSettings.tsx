"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  getOrdersByStore,
  getStoreBySlug,
  getStoreCatalog,
  patchStore,
  subscribeDemoDb,
} from "@/lib/demo-db";
import {
  KITCHEN_SOUNDS,
  kitchenVolumeLevel,
  previewKitchenSound,
  unlockKitchenAudio,
} from "@/lib/audio";
import type { Store, StoreCatalog } from "@/lib/types";
import {
  storeAutoPrintOrders,
  storePrinterCopies,
  storePrinterPaperWidth,
  syncPrinterSettingsPatch,
} from "@/lib/store-printer";
import { UsbPrinterConnectButton } from "@/components/admin/UsbPrinterConnectButton";
import { printOrderEscPos, usbPrinterConnected } from "@/lib/usb-printer";
import { kitchenVisibleOrders } from "@/lib/order-ready";
import { SuccessNotice } from "@/components/ui/Notice";
import { ExpandSection } from "@/components/ui/ExpandSection";
import { AdminInstallButton } from "@/components/pwa/AdminInstallButton";
import { DeliveryFeesEditor } from "@/components/admin/DeliveryFeesEditor";
import { useSavedFlash } from "@/components/admin/auto-save";
import { UnsavedBar } from "@/components/admin/UnsavedBar";
import {
  clearStoreDraft,
  readStoreDraft,
  writeStoreDraft,
} from "@/lib/admin-draft";

function KitchenLookPreview({
  night,
  large,
  tv,
}: {
  night: boolean;
  large: boolean;
  tv: boolean;
}) {
  return (
    <div
      className={`rounded-xl overflow-hidden border ${
        night ? "bg-zinc-950 border-zinc-800 text-zinc-100" : "bg-gray-100 border-slate-200"
      }`}
    >
      <div className={`${night ? "bg-black" : "bg-slate-900"} text-white px-3 py-2 text-[11px] font-bold`}>
        Pedidos · Painel
      </div>
      <div className={`grid grid-cols-3 gap-1.5 p-2 ${tv ? "min-h-36" : ""}`}>
        {["Aguardando", "Produção", "Entrega"].map((col, index) => (
          <div
            key={col}
            className={`rounded-lg p-1.5 border ${night ? "bg-zinc-900 border-zinc-800" : "bg-white"}`}
          >
            <div className={`font-black uppercase opacity-60 ${large || tv ? "text-[10px]" : "text-[9px]"}`}>
              {col}
            </div>
            <div
              className={`mt-1.5 rounded-lg border-2 p-1.5 ${
                index === 0 ? "border-amber-400" : night ? "border-zinc-700" : "border-slate-200"
              }`}
            >
              <div className={`font-bold ${large || tv ? "text-sm" : "text-[11px]"}`}>#1042 Maria</div>
              <div className={`opacity-60 ${large || tv ? "text-[11px]" : "text-[10px]"}`}>
                2 itens · R$ 42
              </div>
              <div className="mt-1.5 h-5 rounded bg-amber-500" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function KitchenSettings({ storeSlug }: { storeSlug: string }) {
  const [store, setStore] = useState<Store | null>(null);
  const [catalog, setCatalog] = useState<StoreCatalog | null>(null);
  const { saved, flash } = useSavedFlash();
  const [dirty, setDirty] = useState(false);
  const [openBlock, setOpenBlock] = useState("visual");
  const dirtyRef = useRef(false);

  useEffect(() => {
    const load = () => {
      const live = getStoreBySlug(storeSlug);
      setCatalog(getStoreCatalog(storeSlug, { includeSoldOut: true }));
      if (!live) {
        setStore(null);
        return;
      }
      if (dirtyRef.current) return;
      const draft = readStoreDraft(live.id, "kitchen");
      setStore(draft ? { ...live, ...draft } : live);
      setDirty(Boolean(draft));
    };
    load();
    return subscribeDemoDb(load);
  }, [storeSlug]);

  if (!store) return <p className="p-6">Loja não encontrada.</p>;
  const current = store;

  function update(patch: Partial<Store>) {
    const synced = syncPrinterSettingsPatch(patch);
    const next = { ...current, ...synced };
    setStore(next);
    writeStoreDraft(current.id, synced, "kitchen");
    dirtyRef.current = true;
    setDirty(true);
  }

  function publish() {
    patchStore(current.id, {
      auto_accept_orders: current.auto_accept_orders,
      auto_print_orders: storeAutoPrintOrders(current),
      prep_minutes: current.prep_minutes ?? 25,
      kitchen_sound: current.kitchen_sound,
      kitchen_beeps: current.kitchen_beeps ?? 3,
      kitchen_volume: kitchenVolumeLevel(current.kitchen_volume),
      kitchen_background_sound: current.kitchen_background_sound !== false,
      printer_paper_width: storePrinterPaperWidth(current),
      printer_copies: storePrinterCopies(current),
      print_delay_ms: current.print_delay_ms,
      kitchen_night: current.kitchen_night,
      kitchen_large_font: current.kitchen_large_font,
      kitchen_tv: current.kitchen_tv,
    });
    clearStoreDraft(current.id, "kitchen");
    dirtyRef.current = false;
    setDirty(false);
    flash();
  }

  return (
    <div className="max-w-3xl mx-auto p-4 space-y-5 pb-16">
      <div>
        <Link href={`/${storeSlug}/admin`} className="text-xs font-bold text-gray-600">
          ← Voltar aos pedidos
        </Link>
        <h1 className="text-2xl font-black mt-2">Configurações do painel</h1>
        <p className="text-sm text-gray-500 mt-1">
          O rascunho fica nesta aba. O painel da cozinha só muda depois de
          Salvar.
        </p>
      </div>
      <UnsavedBar dirty={dirty} onSave={publish} />

      <ExpandSection
        title="Visual da cozinha"
        hint="Noturno, fonte e modo TV"
        open={openBlock === "visual"}
        onToggle={() => setOpenBlock((current) => (current === "visual" ? "" : "visual"))}
      >
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={Boolean(store.kitchen_night)}
            onChange={(event) => update({ kitchen_night: event.target.checked })}
          />
          <span>
            <strong>Modo noturno</strong> — fundo escuro, melhor à noite e com
            menos ofuscamento.
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={Boolean(store.kitchen_large_font)}
            onChange={(event) => update({ kitchen_large_font: event.target.checked })}
          />
          <span>
            <strong>Fonte maior</strong> — lê de longe, no celular apoiado ou no
            tablet.
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={Boolean(store.kitchen_tv)}
            onChange={(event) => update({ kitchen_tv: event.target.checked })}
          />
          <span>
            <strong>Modo TV</strong> — colunas grandes para deixar a tela na
            parede ou na TV da cozinha.
          </span>
        </label>
        <KitchenLookPreview
          night={Boolean(store.kitchen_night)}
          large={Boolean(store.kitchen_large_font)}
          tv={Boolean(store.kitchen_tv)}
        />
        <p className="text-[11px] text-gray-500">
          O preview e o painel de pedidos atualizam na hora.
        </p>
      </ExpandSection>

      <ExpandSection
        title="Taxas de entrega"
        hint="Bairros, domingo e noturna — edite o valor e saia do campo"
        open={openBlock === "taxas"}
        onToggle={() => setOpenBlock((current) => (current === "taxas" ? "" : "taxas"))}
      >
        {catalog ? <DeliveryFeesEditor catalog={catalog} /> : null}
      </ExpandSection>

      <ExpandSection
        title="Pedidos"
        hint="Preparo, aceite automático"
        open={openBlock === "pedidos"}
        onToggle={() => setOpenBlock((current) => (current === "pedidos" ? "" : "pedidos"))}
      >
        <label className="block text-xs font-bold">
          Tempo médio de preparo (minutos)
          <input
            type="number"
            min={5}
            max={180}
            value={store.prep_minutes ?? 25}
            onChange={(event) =>
              update({ prep_minutes: Math.min(180, Math.max(5, Number(event.target.value) || 25)) })
            }
            className="mt-1 w-full border rounded-lg p-2 text-sm font-normal"
          />
          <span className="mt-1 block text-[11px] font-normal text-gray-500">
            Cronômetro da cozinha e previsão de chegada para o cliente.
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={Boolean(store.auto_accept_orders)}
            onChange={(event) => update({ auto_accept_orders: event.target.checked })}
          />
          <span>
            <strong>Aceite automático</strong> enquanto a loja estiver aberta. O
            pedido já entra em produção e pode imprimir sozinho.
          </span>
        </label>
      </ExpandSection>

      <ExpandSection
        title="Som da cozinha"
        hint="Tipo, volume, app e segundo plano"
        open={openBlock === "som"}
        onToggle={() => setOpenBlock((current) => (current === "som" ? "" : "som"))}
      >
        <p className="text-xs text-gray-500">
          O navegador só toca depois de ativar o som na tela de pedidos. Escolha
          um alarme mais forte se o ambiente for barulhento.
        </p>
        <div className="grid sm:grid-cols-2 gap-2">
          {KITCHEN_SOUNDS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                update({ kitchen_sound: item.id });
                void unlockKitchenAudio().then(() =>
                  previewKitchenSound(
                    item.id,
                    store.kitchen_beeps ?? 3,
                    store.kitchen_volume,
                  ),
                );
              }}
              className={`text-left rounded-xl border p-3 ${
                (store.kitchen_sound ?? "sirene") === item.id
                  ? "border-slate-900 bg-slate-50"
                  : "border-slate-200"
              }`}
            >
              <div className="font-bold text-sm">{item.label}</div>
              <div className="text-[11px] text-gray-500">{item.hint}</div>
            </button>
          ))}
        </div>
        <div>
          <p className="text-xs font-bold">Bipar</p>
          <p className="text-[11px] text-gray-500 mb-2">
            Quantas vezes o alarme toca no pedido novo. No aceite manual, se
            ninguém atender, lembra de novo em 5 minutos.
          </p>
          <div className="grid grid-cols-3 gap-2">
            {([1, 2, 3] as const).map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => {
                  update({ kitchen_beeps: count });
                  void unlockKitchenAudio().then(() =>
                    previewKitchenSound(
                      store.kitchen_sound ?? "sirene",
                      count,
                      store.kitchen_volume,
                    ),
                  );
                }}
                className={`text-sm font-bold py-2 rounded-lg border ${
                  (store.kitchen_beeps ?? 3) === count
                    ? "border-slate-900 bg-slate-50"
                    : "border-slate-200"
                }`}
              >
                {count} {count === 1 ? "vez" : "vezes"}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs font-bold">Volume do alarme</p>
        <p className="text-[11px] text-gray-500 mb-2">
          Ajuste o volume dos bipes. A voz “um novo pedido” já sai no máximo do
          navegador.
        </p>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={1}
              max={10}
              step={1}
              value={kitchenVolumeLevel(store.kitchen_volume)}
              onChange={(event) => {
                const next = kitchenVolumeLevel(Number(event.target.value));
                update({ kitchen_volume: next });
              }}
              onPointerUp={(event) => {
                const next = kitchenVolumeLevel(Number(event.currentTarget.value));
                void unlockKitchenAudio().then(() =>
                  previewKitchenSound(store.kitchen_sound ?? "sirene", 1, next),
                );
              }}
              className="flex-1 accent-slate-900"
            />
            <span className="text-sm font-black w-8 text-right">
              {kitchenVolumeLevel(store.kitchen_volume)}
            </span>
          </div>
        </div>
        <div className="border-t pt-3 space-y-3">
          <p className="text-xs font-bold">App do painel e som em segundo plano</p>
          <p className="text-[11px] text-gray-500">
            O cardápio que você já instalou no PC é outro app. Este é o da
            cozinha: fica na tela inicial e continua ouvindo pedidos se a loja
            estiver aberta. Clique em Ativar som uma vez. No Windows, permita
            notificações quando o navegador pedir.
          </p>
          <AdminInstallButton storeSlug={storeSlug} />
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={store.kitchen_background_sound !== false}
              onChange={(event) =>
                update({ kitchen_background_sound: event.target.checked })
              }
            />
            <span>
              <strong>Tocar com a loja aberta</strong>, mesmo se você estiver em
              outro site. Deixe o app do painel aberto (pode ficar atrás). Se
              desligar, o som só toca com esta tela na frente.
            </span>
          </label>
        </div>
      </ExpandSection>

      <ExpandSection
        title="Impressora térmica"
        hint="Largura, vias e impressão automática"
        open={openBlock === "impressora"}
        onToggle={() => setOpenBlock((current) => (current === "impressora" ? "" : "impressora"))}
      >
        <p className="text-xs text-gray-500">
          Preferência: conecte a impressora USB abaixo (Web Serial / ESC/POS).
          O comprovante sai direto na térmica de 58mm, sem janela do Windows.
          Se a USB não estiver conectada, ainda dá para usar o diálogo do
          navegador (impressoras com spooler).
        </p>
        <UsbPrinterConnectButton />
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={storeAutoPrintOrders(store)}
            onChange={(event) => update({ auto_print_orders: event.target.checked })}
          />
          Imprimir automaticamente ao aceitar (manual ou automático)
        </label>
        <div className="grid sm:grid-cols-3 gap-2">
          <label className="text-xs font-bold">
            Largura
            <select
              value={storePrinterPaperWidth(store)}
              onChange={(event) =>
                update({
                  printer_paper_width: event.target.value as "80mm" | "58mm",
                })
              }
              className="mt-1 w-full border rounded-lg p-2 text-sm font-normal"
            >
              <option value="80mm">80 mm (48 caracteres)</option>
              <option value="58mm">58 mm (32 caracteres) — USB térmico</option>
            </select>
          </label>
          <label className="text-xs font-bold">
            Vias
            <input
              type="number"
              min={1}
              max={3}
              value={storePrinterCopies(store)}
              onChange={(event) =>
                update({
                  printer_copies: Math.min(3, Math.max(1, Number(event.target.value) || 1)),
                })
              }
              className="mt-1 w-full border rounded-lg p-2 text-sm font-normal"
            />
          </label>
          <label className="text-xs font-bold">
            Espera (ms)
            <input
              type="number"
              min={100}
              max={3000}
              step={100}
              value={store.print_delay_ms ?? 400}
              onChange={(event) =>
                update({ print_delay_ms: Number(event.target.value) || 400 })
              }
              className="mt-1 w-full border rounded-lg p-2 text-sm font-normal"
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              void (async () => {
                if (!usbPrinterConnected()) {
                  window.alert("Conecte a impressora USB primeiro.");
                  return;
                }
                const orders = kitchenVisibleOrders(getOrdersByStore(store.id));
                const sample = orders[0];
                if (!sample) {
                  window.alert(
                    "Não há pedido recente para testar. Aceite um pedido ou crie um teste no Painel.",
                  );
                  return;
                }
                try {
                  await printOrderEscPos(store, sample, {
                    paper: storePrinterPaperWidth(store),
                  });
                } catch (err) {
                  window.alert(
                    err instanceof Error ? err.message : "Falha ao imprimir via USB.",
                  );
                }
              })();
            }}
            className="text-xs font-bold bg-slate-900 text-white px-3 py-2 rounded-lg"
          >
            Testar ESC/POS na USB
          </button>
          <button
            type="button"
            onClick={() => {
              document.documentElement.style.setProperty(
                "--receipt-width",
                storePrinterPaperWidth(store),
              );
              window.print();
            }}
            className="text-xs font-bold border px-3 py-2 rounded-lg"
          >
            Testar janela do navegador
          </button>
        </div>
      </ExpandSection>

      <SuccessNotice message={saved ? "Painel publicado." : null} />
      <button
        type="button"
        onClick={publish}
        className="bg-slate-900 text-white text-sm font-bold px-4 py-2.5 rounded-xl"
      >
        Salvar painel
      </button>
    </div>
  );
}
