"use client";

import { FormEvent, useEffect, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import {
  getComplementGroupsByStore,
  getStoreCatalog,
  getStoreCoupons,
  getStoreReviews,
  patchStore,
  removeCoupon,
  removeCourier,
  removeProduct,
  saveCategory,
  saveCoupon,
  saveCourier,
  saveProduct,
  setProductSoldOut,
  subscribeDemoDb,
} from "@/lib/demo-db";
import type {
  CatalogProduct,
  Category,
  Coupon,
  MenuLayout,
  Store,
  StoreCatalog,
  WeeklyHours,
} from "@/lib/types";
import {
  GlobalComplementsPanel,
  ProductComplementLinker,
  persistOptionGroups,
} from "@/components/admin/ProductOptionsEditor";
import { productIsSoldOut } from "@/lib/product-stock";
import {
  productDiscountPercentLabel,
  productHasDiscount,
  productListPrice,
  productSellingPrice,
} from "@/lib/product-discount";
import { formatCurrency } from "@/lib/format";
import { ProductPrice } from "@/components/ui/ProductPrice";
import { SuccessNotice } from "@/components/ui/Notice";
import { ImagePicker } from "@/components/ui/ImagePicker";
import { ThemePreview } from "@/components/ui/ThemePreview";
import { ExpandSection } from "@/components/ui/ExpandSection";
import { DeliveryFeesEditor } from "@/components/admin/DeliveryFeesEditor";
import {
  WEEKDAYS,
  normalizeWeeklyHours,
  primaryHoursRange,
} from "@/lib/store-hours";
import { useSavedFlash } from "@/components/admin/auto-save";
import { UnsavedBar } from "@/components/admin/UnsavedBar";
import { ReviewsList } from "@/components/client/ReviewsList";
import { LoyaltySettingsTab } from "@/components/admin/LoyaltySettingsTab";
import { StoreMenuQrCode } from "@/components/admin/StoreMenuQrCode";
import {
  clearStoreDraft,
  readStoreDraft,
  storeDraftDirty,
  writeStoreDraft,
} from "@/lib/admin-draft";

type Tab = "store" | "menu" | "neighborhoods" | "couriers" | "payment" | "coupons" | "reviews" | "loyalty";

function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block text-xs font-bold text-slate-600 ${className}`}>
      {label}
      <div className="mt-1 font-normal">{children}</div>
    </label>
  );
}

function parseMoneyInput(raw: string) {
  return Number(raw.replace(",", ".")) || 0;
}

function DiscountFields({
  price,
  percent,
  amount,
  onPercent,
  onAmount,
}: {
  price: string;
  percent: string;
  amount: string;
  onPercent: (value: string) => void;
  onAmount: (value: string) => void;
}) {
  const preview = {
    price: parseMoneyInput(price),
    discount_percent: parseMoneyInput(percent),
    discount_amount: parseMoneyInput(amount),
  };
  const sale = productSellingPrice(preview);
  const has = productHasDiscount(preview);
  const badge = productDiscountPercentLabel(preview);
  return (
    <div className="md:col-span-2 grid gap-3 md:grid-cols-2">
      <Field label="Desconto %">
        <input
          value={percent}
          onChange={(event) => onPercent(event.target.value)}
          placeholder="0"
          inputMode="decimal"
          className="w-full border rounded-lg p-2 text-sm"
        />
      </Field>
      <Field label="Desconto R$">
        <input
          value={amount}
          onChange={(event) => onAmount(event.target.value)}
          placeholder="0,00"
          inputMode="decimal"
          className="w-full border rounded-lg p-2 text-sm"
        />
      </Field>
      <div className="md:col-span-2 rounded-2xl border bg-slate-950 text-white px-4 py-3">
        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
          Visor — valor no cardápio
        </p>
        {has ? (
          <div className="mt-1.5 flex flex-wrap items-end gap-x-3 gap-y-1">
            <span className="text-slate-400 line-through text-sm">
              {formatCurrency(productListPrice(preview))}
            </span>
            <span className="text-2xl font-black text-emerald-400 leading-none">
              {formatCurrency(sale)}
            </span>
            {badge ? (
              <span className="inline-flex items-center rounded-full bg-red-600 px-2 py-0.5 text-xs font-black text-white">
                {badge}
              </span>
            ) : null}
          </div>
        ) : (
          <p className="mt-1.5 text-2xl font-black leading-none">{formatCurrency(sale)}</p>
        )}
        <p className="mt-2 text-[11px] text-slate-400">
          Só neste item principal. Complementos ficam no valor cheio.
        </p>
      </div>
    </div>
  );
}

const THEME_PRESETS = [
  { label: "Âmbar", value: "#d97706" },
  { label: "Vermelho", value: "#b91c1c" },
  { label: "Verde", value: "#047857" },
  { label: "Azul", value: "#1d4ed8" },
  { label: "Preto", value: "#0f172a" },
  { label: "Rosa", value: "#be123c" },
];

export function StoreSettings({ storeSlug }: { storeSlug: string }) {
  const [tab, setTab] = useState<Tab>("menu");
  const [catalog, setCatalog] = useState<StoreCatalog | null>(null);

  useEffect(() => {
    const load = () =>
      setCatalog(getStoreCatalog(storeSlug, { includeSoldOut: true, includeInactive: true }));
    load();
    return subscribeDemoDb(load);
  }, [storeSlug]);

  if (!catalog) return <p className="p-6">Loja não encontrada.</p>;

  const tabs: { id: Tab; label: string }[] = [
    { id: "store", label: "Loja" },
    { id: "menu", label: "Cardápio" },
    { id: "neighborhoods", label: "Bairros" },
    { id: "couriers", label: "Entregadores" },
    { id: "payment", label: "Pagamento" },
    { id: "coupons", label: "Cupons" },
    { id: "reviews", label: "Avaliações" },
    { id: "loyalty", label: "Selos" },
  ];

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div>
        <h1 className="text-2xl font-black">Configurações do site</h1>
        <p className="text-sm text-gray-500 mt-1">
          Pode trocar de aba: o rascunho fica guardado. O cardápio do cliente só
          muda depois de Salvar. Pedidos, som e impressora ficam em{" "}
          <strong>Painel</strong>.
        </p>
      </div>
      <div className="flex gap-2 flex-wrap">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
              tab === item.id ? "bg-slate-900 text-white" : "bg-white border"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div hidden={tab !== "store"}>
        <StoreTab catalog={catalog} />
      </div>
      <div hidden={tab !== "menu"}>
        <MenuTab catalog={catalog} />
      </div>
      <div hidden={tab !== "neighborhoods"}>
        <NeighborhoodsTab catalog={catalog} />
      </div>
      <div hidden={tab !== "couriers"}>
        <CouriersTab catalog={catalog} />
      </div>
      <div hidden={tab !== "payment"}>
        <PaymentTab catalog={catalog} />
      </div>
      <div hidden={tab !== "coupons"}>
        <CouponsTab catalog={catalog} />
      </div>
      <div hidden={tab !== "reviews"}>
        <StoreReviewsTab storeId={catalog.store.id} />
      </div>
      <div hidden={tab !== "loyalty"}>
        <LoyaltySettingsTab store={catalog.store} />
      </div>
    </div>
  );
}

function StoreTab({ catalog }: { catalog: StoreCatalog }) {
  const draft = readStoreDraft(catalog.store.id);
  const start = { ...catalog.store, ...draft };
  const [name, setName] = useState(start.name);
  const [weeklyHours, setWeeklyHours] = useState<WeeklyHours>(
    normalizeWeeklyHours(start),
  );
  const [menuLayout, setMenuLayout] = useState<MenuLayout>(
    start.menu_layout === "grid" ? "grid" : "list",
  );
  const [logoUrl, setLogoUrl] = useState(start.logo_url ?? "");
  const [whatsapp, setWhatsapp] = useState(start.whatsapp ?? "");
  const [sundayFee, setSundayFee] = useState(String(start.extra_sunday_fee ?? 0));
  const [nightFee, setNightFee] = useState(String(start.extra_night_fee ?? 0));
  const [nightStarts, setNightStarts] = useState(start.night_starts_at ?? "22:00");
  const [cnpj, setCnpj] = useState(start.cnpj ?? "");
  const [prepMinutes, setPrepMinutes] = useState(String(start.prep_minutes ?? 25));
  const [coverUrl, setCoverUrl] = useState(start.cover_url ?? "");
  const [coverPosition, setCoverPosition] = useState(start.cover_position ?? 50);
  const [theme, setTheme] = useState(start.primary_color);
  const { saved, flash } = useSavedFlash();
  const [dirty, setDirty] = useState(() => storeDraftDirty(catalog.store.id));
  const [openBlock, setOpenBlock] = useState<
    "dados" | "horario" | "visual" | "taxas" | "qrcode" | ""
  >("dados");

  function remember(patch: Partial<Store>) {
    writeStoreDraft(catalog.store.id, patch);
    setDirty(true);
  }

  function publish() {
    const weekly = normalizeWeeklyHours({
      hours: primaryHoursRange(weeklyHours),
      weekly_hours: weeklyHours,
    });
    setWeeklyHours(weekly);
    patchStore(catalog.store.id, {
      name: name.trim() || catalog.store.name,
      hours: primaryHoursRange(weekly),
      weekly_hours: weekly,
      menu_layout: menuLayout,
      logo_url: logoUrl.trim() || null,
      whatsapp: whatsapp.trim(),
      extra_sunday_fee: Number(sundayFee.replace(",", ".")) || 0,
      extra_night_fee: Number(nightFee.replace(",", ".")) || 0,
      night_starts_at: nightStarts.trim() || "22:00",
      cnpj: cnpj.trim(),
      prep_minutes: Number(prepMinutes) || 25,
      cover_url: coverUrl.trim(),
      cover_position: coverPosition,
      primary_color: theme.trim() || catalog.store.primary_color,
      pix_key: readStoreDraft(catalog.store.id)?.pix_key ?? catalog.store.pix_key,
      picpay_user:
        readStoreDraft(catalog.store.id)?.picpay_user ?? catalog.store.picpay_user,
    });
    clearStoreDraft(catalog.store.id);
    setDirty(false);
    flash();
  }

  useEffect(() => {
    if (dirty) return;
    setName(catalog.store.name);
    setWeeklyHours(normalizeWeeklyHours(catalog.store));
    setMenuLayout(catalog.store.menu_layout === "grid" ? "grid" : "list");
    setLogoUrl(catalog.store.logo_url ?? "");
    setCoverUrl(catalog.store.cover_url ?? "");
    setCoverPosition(catalog.store.cover_position ?? 50);
    setTheme(catalog.store.primary_color);
    setWhatsapp(catalog.store.whatsapp ?? "");
    setSundayFee(String(catalog.store.extra_sunday_fee ?? 0));
    setNightFee(String(catalog.store.extra_night_fee ?? 0));
    setNightStarts(catalog.store.night_starts_at ?? "22:00");
    setCnpj(catalog.store.cnpj ?? "");
    setPrepMinutes(String(catalog.store.prep_minutes ?? 25));
  }, [
    catalog.store.name,
    catalog.store.hours,
    catalog.store.weekly_hours,
    catalog.store.menu_layout,
    catalog.store.logo_url,
    catalog.store.cover_url,
    catalog.store.cover_position,
    catalog.store.primary_color,
    catalog.store.whatsapp,
    catalog.store.extra_sunday_fee,
    catalog.store.extra_night_fee,
    catalog.store.night_starts_at,
    catalog.store.cnpj,
    catalog.store.prep_minutes,
  ]);

  function setHours(next: WeeklyHours) {
    setWeeklyHours(next);
    remember({ weekly_hours: next, hours: primaryHoursRange(next) });
  }

  return (
    <div className="space-y-3">
      <UnsavedBar dirty={dirty} onSave={publish} />
      <ExpandSection
        title="Dados da loja"
        hint="Nome, WhatsApp, CNPJ e logo"
        open={openBlock === "dados"}
        onToggle={() => setOpenBlock((current) => (current === "dados" ? "" : "dados"))}
      >
      <label className="block text-xs font-bold">
        Nome da loja
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => remember({ name: name.trim() || catalog.store.name })}
          className="mt-1 w-full border rounded-lg p-2 text-sm"
        />
      </label>
      <label className="block text-xs font-bold">
        WhatsApp da loja
        <input
          value={whatsapp}
          onChange={(event) => setWhatsapp(event.target.value)}
          onBlur={() => remember({ whatsapp: whatsapp.trim() })}
          placeholder="13 99999-9999"
          className="mt-1 w-full border rounded-lg p-2 text-sm"
        />
      </label>
      <label className="block text-xs font-bold">
        CNPJ (aparece na comanda)
        <input
          value={cnpj}
          onChange={(event) => setCnpj(event.target.value)}
          onBlur={() => remember({ cnpj: cnpj.trim() })}
          placeholder="00.000.000/0001-00"
          className="mt-1 w-full border rounded-lg p-2 text-sm"
        />
      </label>
      <label className="block text-xs font-bold">
        Tempo médio de preparo (minutos)
        <input
          value={prepMinutes}
          onChange={(event) => setPrepMinutes(event.target.value)}
          onBlur={() => remember({ prep_minutes: Number(prepMinutes) || 25 })}
          className="mt-1 w-full border rounded-lg p-2 text-sm"
        />
        <span className="mt-1 block text-[11px] font-normal text-gray-500">
          Usado no cronômetro da cozinha e na previsão de chegada para o cliente.
        </span>
      </label>
      <ImagePicker
        label="Logo da loja"
        kind="logo"
        storeId={catalog.store.id}
        value={logoUrl}
        onChange={(value) => {
          setLogoUrl(value);
          remember({ logo_url: value.trim() || null });
        }}
      />
      </ExpandSection>
      <ExpandSection
        title="Horário"
        hint="Por dia, e os dias que fecha"
        open={openBlock === "horario"}
        onToggle={() => setOpenBlock((current) => (current === "horario" ? "" : "horario"))}
      >
      <div>
        <p className="text-[11px] text-gray-500 mb-2">
          Marque Fecha nos dias que a loja não abre.
        </p>
        <div className="space-y-2">
          {WEEKDAYS.map((day) => {
            const row = weeklyHours[day.id];
            return (
              <div
                key={day.id}
                className="grid grid-cols-[5.5rem_1fr_1fr_auto] gap-2 items-center"
              >
                <span className="text-xs font-bold">{day.label}</span>
                  <input
                    type="time"
                    step={60}
                    disabled={row.closed}
                    value={row.open}
                    onChange={(event) =>
                    setHours({
                      ...weeklyHours,
                      [day.id]: { ...row, open: event.target.value },
                    })
                  }
                  className="border rounded-lg p-1.5 text-sm disabled:opacity-40"
                />
                  <input
                    type="time"
                    step={60}
                    disabled={row.closed}
                    value={row.close}
                    onChange={(event) =>
                    setHours({
                      ...weeklyHours,
                      [day.id]: { ...row, close: event.target.value },
                    })
                  }
                  className="border rounded-lg p-1.5 text-sm disabled:opacity-40"
                />
                <label className="text-[11px] font-bold flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={row.closed}
                    onChange={(event) =>
                      setHours({
                        ...weeklyHours,
                        [day.id]: { ...row, closed: event.target.checked },
                      })
                    }
                  />
                  Fecha
                </label>
              </div>
            );
          })}
        </div>
      </div>
      </ExpandSection>
      <ExpandSection
        title="Visual do cardápio"
        hint="Capa, cor e lista ou grade"
        open={openBlock === "visual"}
        onToggle={() => setOpenBlock((current) => (current === "visual" ? "" : "visual"))}
      >
      <div>
        <p className="text-xs font-bold">Lista do cardápio</p>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {(
            [
              { id: "list", label: "Lista" },
              { id: "grid", label: "Grade" },
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => {
                setMenuLayout(option.id);
                remember({ menu_layout: option.id });
              }}
              className={`text-sm font-bold py-2 rounded-lg border ${
                menuLayout === option.id
                  ? "border-slate-900 bg-slate-50"
                  : "border-slate-200"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <ImagePicker
        label="Foto de capa do cardápio"
        kind="cover"
        storeId={catalog.store.id}
        value={coverUrl}
        onChange={(value) => {
          setCoverUrl(value);
          remember({ cover_url: value.trim() });
        }}
        objectPosition={`center ${coverPosition}%`}
      />
      {coverUrl ? (
        <div>
          <p className="text-xs font-bold">Enquadramento da capa</p>
          <p className="text-[11px] text-gray-500 mb-2">
            Arraste para subir ou descer o recorte e centralizar o que importa.
          </p>
          <div className="relative h-28 rounded-xl overflow-hidden border mb-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverUrl}
              alt=""
              className="absolute inset-0 size-full object-cover"
              style={{ objectPosition: `center ${coverPosition}%` }}
            />
          </div>
          <div className="flex items-center gap-2 text-[11px] text-gray-500">
            <span>Cima</span>
            <input
              type="range"
              min={0}
              max={100}
              value={coverPosition}
              onChange={(event) => setCoverPosition(Number(event.target.value))}
              onPointerUp={(event) =>
                remember({ cover_position: Number(event.currentTarget.value) })
              }
              className="flex-1"
            />
            <span>Baixo</span>
          </div>
        </div>
      ) : null}
      <label className="block text-xs font-bold">
        Cor do tema
        <input
          type="color"
          value={theme.startsWith("#") && theme.length === 7 ? theme : "#0f172a"}
          onChange={(event) => {
            setTheme(event.target.value);
            remember({ primary_color: event.target.value });
          }}
          className="mt-1 h-10 w-full border rounded-lg"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {THEME_PRESETS.map((preset) => (
          <button
            key={preset.value}
            type="button"
            onClick={() => {
              setTheme(preset.value);
              remember({ primary_color: preset.value });
            }}
            className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg border ${
              theme.toLowerCase() === preset.value
                ? "border-slate-900 ring-2 ring-slate-900/20"
                : "border-slate-200"
            }`}
          >
            <span
              className="inline-block size-3 rounded-full mr-1.5 align-middle"
              style={{ backgroundColor: preset.value }}
            />
            {preset.label}
          </button>
        ))}
      </div>
      <ThemePreview color={theme} storeName={name} />
      </ExpandSection>
      <ExpandSection
        title="Taxas extras"
        hint="Domingo e horário da noite"
        open={openBlock === "taxas"}
        onToggle={() => setOpenBlock((current) => (current === "taxas" ? "" : "taxas"))}
      >
      <div className="grid md:grid-cols-3 gap-2">
        <label className="block text-xs font-bold">
          Taxa extra domingo
          <input
            value={sundayFee}
            onChange={(event) => setSundayFee(event.target.value)}
            onBlur={() =>
              remember({ extra_sunday_fee: Number(sundayFee.replace(",", ".")) || 0 })
            }
            className="mt-1 w-full border rounded-lg p-2 text-sm"
          />
        </label>
        <label className="block text-xs font-bold">
          Taxa extra noturna
          <input
            value={nightFee}
            onChange={(event) => setNightFee(event.target.value)}
            onBlur={() =>
              remember({ extra_night_fee: Number(nightFee.replace(",", ".")) || 0 })
            }
            className="mt-1 w-full border rounded-lg p-2 text-sm"
          />
        </label>
        <label className="block text-xs font-bold">
          Noite a partir de
          <input
            value={nightStarts}
            onChange={(event) => setNightStarts(event.target.value)}
            onBlur={() => remember({ night_starts_at: nightStarts.trim() || "22:00" })}
            placeholder="22:00"
            className="mt-1 w-full border rounded-lg p-2 text-sm"
          />
        </label>
      </div>
      </ExpandSection>
      <ExpandSection
        title="QR Code do cardápio"
        hint="Baixe PNG para panfleto e embalagem"
        open={openBlock === "qrcode"}
        onToggle={() => setOpenBlock((current) => (current === "qrcode" ? "" : "qrcode"))}
      >
        <StoreMenuQrCode
          storeSlug={catalog.store.slug}
          storeName={name.trim() || catalog.store.name}
        />
      </ExpandSection>
      <SuccessNotice message={saved ? "Publicado no site." : null} />
      <button
        type="button"
        onClick={publish}
        className="bg-slate-900 text-white text-xs font-bold px-4 py-2.5 rounded-lg"
      >
        Salvar
      </button>
    </div>
  );
}

function MenuTab({ catalog }: { catalog: StoreCatalog }) {
  const categories = [...catalog.categories].sort((left, right) => left.order - right.order);
  const [menuView, setMenuView] = useState<"products" | "complements">("products");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [discountPercent, setDiscountPercent] = useState("");
  const [discountAmount, setDiscountAmount] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [categoryName, setCategoryName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [linkedGroupIds, setLinkedGroupIds] = useState<string[]>([]);
  const [trackStock, setTrackStock] = useState(false);
  const [stockQty, setStockQty] = useState("");
  const [showNewOptions, setShowNewOptions] = useState(false);
  const [openBlock, setOpenBlock] = useState(
    categories.length === 0 ? "categories" : categories[0]?.id ?? "",
  );

  function addCategory(event: FormEvent) {
    event.preventDefault();
    if (!categoryName.trim()) return;
    const id = crypto.randomUUID();
    saveCategory({
      id,
      store_id: catalog.store.id,
      name: categoryName.trim(),
      order: categories.length + 1,
      active: true,
    });
    setCategoryName("");
    setCategoryId(id);
    setOpenBlock(id);
  }

  function renameCategory(category: Category, nextName: string) {
    const next = nextName.trim();
    if (!next || next === category.name) return;
    saveCategory({ ...category, name: next });
  }

  function moveCategory(categoryIdToMove: string, direction: -1 | 1) {
    const index = categories.findIndex((item) => item.id === categoryIdToMove);
    const swap = index + direction;
    if (index < 0 || swap < 0 || swap >= categories.length) return;
    const next = [...categories];
    const [moved] = next.splice(index, 1);
    next.splice(swap, 0, moved);
    next.forEach((item, order) => saveCategory({ ...item, order: order + 1 }));
  }

  function addProduct(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || !categoryId) return;
    const productId = crypto.randomUUID();
    saveProduct({
      id: productId,
      store_id: catalog.store.id,
      category_id: categoryId,
      name: name.trim(),
      description: description.trim(),
      price: Number(price.replace(",", ".")) || 0,
      discount_percent: parseMoneyInput(discountPercent),
      discount_amount: parseMoneyInput(discountAmount),
      image_url: imageUrl.trim() || null,
      active: true,
      sold_out: false,
      track_stock: trackStock,
      stock_qty: trackStock ? Number(stockQty.replace(",", ".")) || 0 : null,
    });
    persistOptionGroups(
      { id: productId, store_id: catalog.store.id },
      linkedGroupIds,
    );
    setName("");
    setDescription("");
    setPrice("");
    setDiscountPercent("");
    setDiscountAmount("");
    setImageUrl("");
    setLinkedGroupIds([]);
    setShowNewOptions(false);
    setTrackStock(false);
    setStockQty("");
    setEditingId(productId);
    setOpenBlock(categoryId);
  }

  return (
    <div className="space-y-3">
      <StoreMenuQrCode
        storeSlug={catalog.store.slug}
        storeName={catalog.store.name}
      />
      <div className="flex gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => setMenuView("products")}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
            menuView === "products" ? "bg-slate-900 text-white" : "bg-white border"
          }`}
        >
          Produtos
        </button>
        <button
          type="button"
          onClick={() => setMenuView("complements")}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
            menuView === "complements" ? "bg-slate-900 text-white" : "bg-white border"
          }`}
        >
          Complementos / Adicionais
        </button>
      </div>

      {menuView === "complements" ? (
        <div className="bg-white border rounded-2xl p-4">
          <h2 className="font-black text-lg">Complementos / Adicionais globais</h2>
          <p className="text-xs text-gray-500 mt-1 mb-3">
            Site → Cardápio → Complementos. Crie uma vez e reutilize em vários produtos.
          </p>
          <GlobalComplementsPanel storeId={catalog.store.id} />
        </div>
      ) : null}

      <div hidden={menuView !== "products"} className="space-y-3">
      <p className="text-[11px] text-gray-500 px-1">
        Abra um bloco com ▾. Cadastre o produto e vincule os grupos de complementos
        já criados na aba Complementos.
      </p>
      <ExpandSection
        title="Categorias"
        hint="Criar, renomear e mudar a ordem"
        badge={`${categories.length}`}
        open={openBlock === "categories"}
        onToggle={() => setOpenBlock((current) => (current === "categories" ? "" : "categories"))}
      >
        <form onSubmit={addCategory} className="flex gap-2">
          <input
            value={categoryName}
            onChange={(event) => setCategoryName(event.target.value)}
            placeholder="Nova categoria"
            className="flex-1 border rounded-lg p-2 text-sm"
          />
          <button className="bg-slate-900 text-white text-xs font-bold px-3 rounded-lg">
            Adicionar
          </button>
        </form>
        {categories.length === 0 ? (
          <p className="text-xs text-gray-500">Crie uma categoria antes dos produtos.</p>
        ) : (
          <div className="space-y-2">
            {categories.map((category, index) => (
              <div key={category.id} className="flex items-center gap-2">
                <input
                  defaultValue={category.name}
                  onBlur={(event) => renameCategory(category, event.target.value)}
                  className="flex-1 min-w-0 border rounded-lg p-2 text-sm"
                />
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => moveCategory(category.id, -1)}
                  className="text-xs font-bold border rounded-lg px-2 py-1.5 disabled:opacity-30"
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={index === categories.length - 1}
                  onClick={() => moveCategory(category.id, 1)}
                  className="text-xs font-bold border rounded-lg px-2 py-1.5 disabled:opacity-30"
                >
                  ↓
                </button>
              </div>
            ))}
          </div>
        )}
      </ExpandSection>

      <ExpandSection
        title="Novo produto"
        hint="Nome, preço, foto e complementos opcionais"
        open={openBlock === "new"}
        onToggle={() => setOpenBlock((current) => (current === "new" ? "" : "new"))}
      >
        {categories.length === 0 ? (
          <p className="text-xs text-gray-500">Primeiro crie uma categoria acima.</p>
        ) : (
          <form onSubmit={addProduct} className="grid gap-3 md:grid-cols-2">
            <Field label="Nome">
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Ex: Açaí 500ml"
                className="w-full border rounded-lg p-2 text-sm"
              />
            </Field>
            <Field label="Preço">
              <input
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                placeholder="18,00"
                className="w-full border rounded-lg p-2 text-sm"
              />
            </Field>
            <DiscountFields
              price={price}
              percent={discountPercent}
              amount={discountAmount}
              onPercent={setDiscountPercent}
              onAmount={setDiscountAmount}
            />
            <Field label="Descrição" className="md:col-span-2">
              <input
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="O que aparece no cardápio"
                className="w-full border rounded-lg p-2 text-sm"
              />
            </Field>
            <Field label="Categoria" className="md:col-span-2">
              <select
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                className="w-full border rounded-lg p-2 text-sm"
              >
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </Field>
            <ImagePicker
              label="Foto do produto"
              storeId={catalog.store.id}
              value={imageUrl}
              onChange={setImageUrl}
            />
            <label className="flex items-start gap-2 text-xs font-bold text-slate-600 md:col-span-2">
              <input
                type="checkbox"
                checked={trackStock}
                onChange={(event) => setTrackStock(event.target.checked)}
                className="mt-0.5"
              />
              <span>
                Controlar estoque
                <span className="block font-normal text-[11px] text-gray-500">
                  Deixe desligado se o item não precisa de quantidade (ex.: açaí
                  montado na hora).
                </span>
              </span>
            </label>
            {trackStock ? (
              <Field label="Quantidade em estoque">
                <input
                  value={stockQty}
                  onChange={(event) => setStockQty(event.target.value)}
                  placeholder="Ex: 20"
                  inputMode="numeric"
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </Field>
            ) : null}
            <div className="md:col-span-2">
              <ExpandSection
                title="Vincular complementos"
                hint="Marque grupos já criados na aba Complementos"
                badge={linkedGroupIds.length ? `${linkedGroupIds.length}` : undefined}
                nested
                open={showNewOptions}
                onToggle={() => setShowNewOptions((value) => !value)}
              >
                <NewProductComplementPicker
                  storeId={catalog.store.id}
                  selected={linkedGroupIds}
                  onChange={setLinkedGroupIds}
                />
              </ExpandSection>
            </div>
            <button className="bg-slate-900 text-white text-xs font-bold px-3 py-2.5 rounded-lg md:col-span-2">
              Salvar produto
            </button>
          </form>
        )}
      </ExpandSection>

      {categories.map((category) => {
        const products = catalog.products.filter(
          (product) => product.category_id === category.id,
        );
        return (
          <ExpandSection
            key={category.id}
            title={category.name}
            badge={`${products.length}`}
            open={openBlock === category.id}
            onToggle={() =>
              setOpenBlock((current) => (current === category.id ? "" : category.id))
            }
          >
            {products.length === 0 ? (
              <p className="text-xs text-gray-500">Nenhum item nesta categoria.</p>
            ) : null}
            {products.map((product) => {
              const open = editingId === product.id;
              const extras = product.options.reduce(
                (sum, option) => sum + option.items.length,
                0,
              );
              return (
                <div
                  key={product.id}
                  className={`border rounded-xl overflow-hidden bg-white ${
                    productIsSoldOut(product) || !product.active ? "opacity-80" : ""
                  }`}
                >
                  <div className="flex items-center gap-2 p-3">
                    <button
                      type="button"
                      className="flex items-center gap-2 min-w-0 text-left flex-1"
                      onClick={() => setEditingId(open ? null : product.id)}
                    >
                      {product.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={product.image_url}
                          alt=""
                          className="size-10 rounded-lg object-cover border shrink-0"
                        />
                      ) : (
                        <div className="size-10 rounded-lg border bg-slate-50 shrink-0" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold truncate">
                          {product.name}
                        </span>
                        <span className="block text-[11px] text-gray-500 font-normal">
                          <ProductPrice product={product} />
                          {extras > 0 ? ` · ${extras} complementos` : ""}
                          {productIsSoldOut(product) ? " · esgotado" : ""}
                          {!product.active ? " · fora do cardápio" : ""}
                        </span>
                      </span>
                      <ChevronDown
                        className={`size-4 text-slate-400 shrink-0 transition-transform ${
                          open ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    <div className="flex flex-col gap-1 shrink-0">
                      <button
                        type="button"
                        className="text-[11px] font-bold"
                        onClick={() =>
                          setProductSoldOut(product.id, !productIsSoldOut(product))
                        }
                      >
                        {productIsSoldOut(product) ? "Disponível" : "Esgotado"}
                      </button>
                      <button
                        type="button"
                        className="text-[11px] font-bold text-slate-700"
                        onClick={() =>
                          saveProduct({ ...product, active: !product.active })
                        }
                      >
                        {product.active ? "Tirar do cardápio" : "Voltar ao cardápio"}
                      </button>
                      <button
                        type="button"
                        className="text-red-600 text-[11px] font-bold"
                        onClick={() => {
                          if (window.confirm(`Excluir ${product.name} do cardápio?`)) {
                            removeProduct(product.id);
                            if (editingId === product.id) setEditingId(null);
                          }
                        }}
                      >
                        Excluir
                      </button>
                    </div>
                  </div>
                  {open ? (
                    <ProductEditor key={product.id} product={product} categories={categories} />
                  ) : null}
                </div>
              );
            })}
          </ExpandSection>
        );
      })}
      </div>
    </div>
  );
}

function NewProductComplementPicker({
  storeId,
  selected,
  onChange,
}: {
  storeId: string;
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const groups = getComplementGroupsByStore(storeId);
  if (groups.length === 0) {
    return (
      <p className="text-xs text-gray-500">
        Nenhum grupo ainda. Vá em <strong>Complementos / Adicionais</strong> e crie
        antes de vincular.
      </p>
    );
  }
  return (
    <div className="space-y-2">
      {groups.map((group) => {
        const checked = selected.includes(group.id);
        return (
          <label
            key={group.id}
            className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-sm ${
              checked ? "border-slate-900 bg-slate-50" : "border-slate-200"
            }`}
          >
            <input
              type="checkbox"
              className="mt-1"
              checked={checked}
              onChange={() =>
                onChange(
                  checked
                    ? selected.filter((id) => id !== group.id)
                    : [...selected, group.id],
                )
              }
            />
            <span>
              <span className="font-bold block">{group.name}</span>
              <span className="text-[11px] text-gray-500">
                {group.items.length} item(ns) · máx. {group.max_quantity}
              </span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

function ProductEditor({
  product,
  categories,
}: {
  product: CatalogProduct;
  categories: Category[];
}) {
  const [name, setName] = useState(product.name);
  const [description, setDescription] = useState(product.description);
  const [price, setPrice] = useState(String(product.price));
  const [discountPercent, setDiscountPercent] = useState(
    product.discount_percent ? String(product.discount_percent) : "",
  );
  const [discountAmount, setDiscountAmount] = useState(
    product.discount_amount ? String(product.discount_amount) : "",
  );
  const [imageUrl, setImageUrl] = useState(product.image_url ?? "");
  const [categoryId, setCategoryId] = useState(product.category_id);
  const { saved, flash } = useSavedFlash();
  const [showOptions, setShowOptions] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [trackStock, setTrackStock] = useState(Boolean(product.track_stock));
  const [stockQty, setStockQty] = useState(
    product.track_stock ? String(product.stock_qty ?? 0) : "",
  );

  function mark(next: () => void) {
    next();
    setDirty(true);
  }

  function publish() {
    saveProduct({
      ...product,
      category_id: categoryId,
      name: name.trim() || product.name,
      description: description.trim(),
      price: Number(price.replace(",", ".")) || 0,
      discount_percent: parseMoneyInput(discountPercent),
      discount_amount: parseMoneyInput(discountAmount),
      image_url: imageUrl.trim() || null,
      track_stock: trackStock,
      stock_qty: trackStock ? Number(stockQty.replace(",", ".")) || 0 : null,
    });
    setDirty(false);
    flash();
  }

  return (
    <div className="space-y-3 p-3 border-t bg-slate-50">
      <UnsavedBar dirty={dirty} onSave={publish} />
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Nome">
          <input
            value={name}
            onChange={(event) => mark(() => setName(event.target.value))}
            className="w-full border rounded-lg p-2 text-sm"
          />
        </Field>
        <Field label="Preço">
          <input
            value={price}
            onChange={(event) => mark(() => setPrice(event.target.value))}
            className="w-full border rounded-lg p-2 text-sm"
          />
        </Field>
        <DiscountFields
          price={price}
          percent={discountPercent}
          amount={discountAmount}
          onPercent={(value) => mark(() => setDiscountPercent(value))}
          onAmount={(value) => mark(() => setDiscountAmount(value))}
        />
        <Field label="Descrição" className="md:col-span-2">
          <input
            value={description}
            onChange={(event) => mark(() => setDescription(event.target.value))}
            className="w-full border rounded-lg p-2 text-sm"
          />
        </Field>
        <Field label="Categoria" className="md:col-span-2">
          <select
            value={categoryId}
            onChange={(event) => mark(() => setCategoryId(event.target.value))}
            className="w-full border rounded-lg p-2 text-sm"
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </Field>
        <ImagePicker
          label="Foto do produto"
          storeId={product.store_id}
          value={imageUrl}
          onChange={(value) => mark(() => setImageUrl(value))}
        />
        <label className="flex items-start gap-2 text-xs font-bold text-slate-600 md:col-span-2">
          <input
            type="checkbox"
            checked={trackStock}
            onChange={(event) =>
              mark(() => setTrackStock(event.target.checked))
            }
            className="mt-0.5"
          />
          <span>
            Controlar estoque
            <span className="block font-normal text-[11px] text-gray-500">
              Opcional. Só ligue se este item precisa de quantidade.
            </span>
          </span>
        </label>
        {trackStock ? (
          <Field label="Quantidade em estoque">
            <input
              value={stockQty}
              onChange={(event) => mark(() => setStockQty(event.target.value))}
              inputMode="numeric"
              className="w-full border rounded-lg p-2 text-sm"
            />
          </Field>
        ) : null}
        <button
          type="button"
          onClick={publish}
          className="bg-slate-900 text-white text-xs font-bold px-3 py-2.5 rounded-lg md:col-span-2"
        >
          Salvar produto
        </button>
      </div>
      <SuccessNotice message={saved ? "Produto publicado." : null} />
      <ExpandSection
        title="Complementos e adicionais"
        hint="Vincule grupos globais já cadastrados"
        badge={`${product.options.length}`}
        nested
        open={showOptions}
        onToggle={() => setShowOptions((value) => !value)}
      >
        <ProductComplementLinker product={product} />
      </ExpandSection>
    </div>
  );
}

function NeighborhoodsTab({ catalog }: { catalog: StoreCatalog }) {
  return (
    <div className="bg-white p-4 rounded-2xl border">
      <DeliveryFeesEditor catalog={catalog} />
    </div>
  );
}

function CouriersTab({ catalog }: { catalog: StoreCatalog }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  function add(event: FormEvent) {
    event.preventDefault();
    const nextName = name.trim();
    const nextPhone = phone.trim();
    if (!nextName || !nextPhone) return;
    saveCourier({
      id: crypto.randomUUID(),
      store_id: catalog.store.id,
      name: nextName,
      phone: nextPhone,
      active: true,
    });
    setName("");
    setPhone("");
  }

  return (
    <div className="space-y-3">
      <form onSubmit={add} className="bg-white p-4 rounded-xl border grid gap-2 md:grid-cols-2">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Nome do motoboy"
          required
          className="border rounded-lg p-2 text-sm"
        />
        <input
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder="Telefone"
          required
          className="border rounded-lg p-2 text-sm"
        />
        <button className="bg-slate-900 text-white text-xs font-bold px-3 py-2 rounded-lg md:col-span-2">
          Cadastrar entregador
        </button>
      </form>
      {catalog.couriers.length === 0 ? (
        <p className="text-xs text-gray-500 px-1">Nenhum entregador cadastrado ainda.</p>
      ) : null}
      {catalog.couriers.map((courier) => (
        <div
          key={courier.id}
          className="bg-white p-3 rounded-xl border text-sm flex justify-between items-center gap-2"
        >
          <span>
            {courier.name} · {courier.phone}
          </span>
          <button
            type="button"
            className="text-red-600 text-xs font-bold"
            onClick={() => {
              if (window.confirm(`Excluir ${courier.name} da equipe?`)) {
                removeCourier(courier.id);
              }
            }}
          >
            Excluir
          </button>
        </div>
      ))}
    </div>
  );
}

function PaymentTab({ catalog }: { catalog: StoreCatalog }) {
  const draft = readStoreDraft(catalog.store.id);
  const [pixKey, setPixKey] = useState(draft?.pix_key ?? catalog.store.pix_key);
  const [picpayUser, setPicpayUser] = useState(
    draft?.picpay_user ?? catalog.store.picpay_user ?? "",
  );
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [sellerToken, setSellerToken] = useState("");
  const [apiOn, setApiOn] = useState(Boolean(catalog.store.picpay_api));
  const [apiBusy, setApiBusy] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [mpOn, setMpOn] = useState(false);
  const [mpHint, setMpHint] = useState("");
  const [mpPublicKey, setMpPublicKey] = useState("");
  const [mpAccessToken, setMpAccessToken] = useState("");
  const [mpWebhookSecret, setMpWebhookSecret] = useState("");
  const [mpBusy, setMpBusy] = useState(false);
  const [mpError, setMpError] = useState<string | null>(null);
  const { saved, flash } = useSavedFlash();
  const [dirty, setDirty] = useState(() =>
    Boolean(draft?.pix_key || draft?.picpay_user),
  );

  useEffect(() => {
    void fetch(`/api/picpay/credentials?storeId=${encodeURIComponent(catalog.store.id)}`, {
      credentials: "include",
    })
      .then((response) => response.json())
      .then((data: { connected?: boolean }) => setApiOn(Boolean(data.connected)))
      .catch(() => undefined);
    void fetch(`/api/payments/credentials?storeId=${encodeURIComponent(catalog.store.id)}`, {
      credentials: "include",
    })
      .then((response) => response.json())
      .then((data: { connected?: boolean; publicKeyHint?: string }) => {
        setMpOn(Boolean(data.connected));
        setMpHint(data.publicKeyHint ?? "");
      })
      .catch(() => undefined);
  }, [catalog.store.id]);

  function mark(patch: { pix_key?: string; picpay_user?: string }) {
    writeStoreDraft(catalog.store.id, patch);
    setDirty(true);
  }

  function publish() {
    patchStore(catalog.store.id, {
      pix_key: pixKey.trim(),
      picpay_user: picpayUser.trim().replace(/^@/, ""),
      picpay_api: apiOn,
    });
    setDirty(false);
    flash();
  }

  async function saveApi() {
    setApiError(null);
    setApiBusy(true);
    const response = await fetch("/api/picpay/credentials", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storeId: catalog.store.id,
        clientId,
        clientSecret,
        sellerToken,
      }),
    });
    const data = (await response.json()) as { error?: string; remote?: boolean };
    setApiBusy(false);
    if (!response.ok) {
      setApiError(data.error || "Não salvou as credenciais.");
      return;
    }
    setApiOn(true);
    patchStore(catalog.store.id, { picpay_api: true });
    setClientSecret("");
    setSellerToken("");
    flash();
    if (data.error) setApiError(data.error);
  }

  async function saveMp() {
    setMpError(null);
    setMpBusy(true);
    const response = await fetch("/api/payments/credentials", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storeId: catalog.store.id,
        publicKey: mpPublicKey,
        accessToken: mpAccessToken,
        webhookSecret: mpWebhookSecret,
      }),
    });
    const data = (await response.json()) as { error?: string; remote?: boolean };
    setMpBusy(false);
    if (!response.ok) {
      setMpError(data.error || "Não salvou o Mercado Pago.");
      return;
    }
    setMpOn(true);
    setMpAccessToken("");
    setMpWebhookSecret("");
    flash();
    if (data.error) setMpError(data.error);
  }

  return (
    <div className="bg-white p-4 rounded-xl border space-y-4">
      <UnsavedBar dirty={dirty} onSave={publish} />
      <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 space-y-2">
        <p className="text-xs font-black text-sky-950">Mercado Pago desta loja</p>
        <p className="text-[11px] text-sky-900 leading-relaxed">
          Cada loja usa a própria conta. Pix automático, Google Pay e cartão
          no site só aparecem depois de ligar as chaves desta loja. Na Fast, as
          chaves da Vercel já valem. Na Carioca Burguers, cole Public Key,
          Access Token e o segredo do webhook da conta dela.
        </p>
        <p className="text-[11px] text-sky-900 leading-relaxed">
          Enquanto a Carioca (ou qualquer loja) não tiver Mercado Pago ligado, o
          cliente só vê Pix com a chave da loja — e manda o comprovante no
          WhatsApp — ou pagar na entrega.
        </p>
        <p className="text-[11px] text-sky-900 leading-relaxed">
          Para o QR Code do Pix aparecer, essa conta Mercado Pago precisa ter
          uma chave Pix cadastrada. No app: Pix → Gerenciar chaves → chave
          aleatória. Chave de telefone às vezes falha; a aleatória funciona.
        </p>
        {mpOn ? (
          <p className="text-xs font-bold text-emerald-800">
            Mercado Pago ligado nesta loja
            {mpHint ? ` (${mpHint})` : ""}.
          </p>
        ) : (
          <p className="text-xs font-bold text-amber-800">
            Ainda sem conta nesta loja. O checkout mostra só Pix (chave da loja
            + comprovante no WhatsApp) e pagar na entrega, até ligar o Mercado
            Pago.
          </p>
        )}
        <label className="block text-xs font-bold text-sky-950">
          Public Key
          <input
            value={mpPublicKey}
            onChange={(event) => setMpPublicKey(event.target.value)}
            className="mt-1 w-full border rounded-lg p-2 text-sm font-mono"
            autoComplete="off"
            placeholder="APP_USR-..."
          />
        </label>
        <label className="block text-xs font-bold text-sky-950">
          Access Token
          <input
            type="password"
            value={mpAccessToken}
            onChange={(event) => setMpAccessToken(event.target.value)}
            className="mt-1 w-full border rounded-lg p-2 text-sm font-mono"
            autoComplete="off"
          />
        </label>
        <label className="block text-xs font-bold text-sky-950">
          Segredo do webhook
          <input
            type="password"
            value={mpWebhookSecret}
            onChange={(event) => setMpWebhookSecret(event.target.value)}
            className="mt-1 w-full border rounded-lg p-2 text-sm font-mono"
            autoComplete="off"
          />
        </label>
        <p className="text-[11px] text-sky-900">
          Webhook no painel do Mercado Pago desta conta:{" "}
          <code className="font-mono break-all">
            https://www.pedidosbertioga.com.br/api/payments/webhook
          </code>
        </p>
        {mpError ? <p className="text-xs font-bold text-red-600">{mpError}</p> : null}
        <button
          type="button"
          disabled={mpBusy}
          onClick={() => void saveMp()}
          className="bg-sky-800 text-white text-xs font-bold px-4 py-2 rounded-lg disabled:opacity-60"
        >
          {mpBusy ? "Ligando..." : "Ligar Mercado Pago desta loja"}
        </button>
      </div>
      <label className="block text-xs font-bold">
        Chave PIX da loja (usada até o Mercado Pago estar ligado, e como reserva
        se o QR automático não sair)
        <input
          value={pixKey}
          onChange={(event) => {
            setPixKey(event.target.value);
            mark({ pix_key: event.target.value });
          }}
          className="mt-1 w-full border rounded-lg p-2 text-sm"
        />
      </label>

      <div className="border-t pt-3 space-y-2">
        <p className="text-xs font-black">PicPay automático (API Empresas)</p>
        <p className="text-[11px] text-gray-500">
          No PicPay Empresas: Integrações → Carteira PicPay Ecommerce → Gerar
          credenciais. Cole aqui. O cliente paga no app e o pedido marca{" "}
          <strong>PicPay confirmado</strong> sozinho.
        </p>
        {apiOn ? (
          <p className="text-xs font-bold text-emerald-800">API do PicPay ligada nesta loja.</p>
        ) : (
          <p className="text-xs font-bold text-amber-800">
            API ainda não ligada. Sem ela, o cliente só paga e manda comprovante.
          </p>
        )}
        <label className="block text-xs font-bold">
          client_id
          <input
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            className="mt-1 w-full border rounded-lg p-2 text-sm font-mono"
            autoComplete="off"
          />
        </label>
        <label className="block text-xs font-bold">
          client_secret
          <input
            type="password"
            value={clientSecret}
            onChange={(event) => setClientSecret(event.target.value)}
            className="mt-1 w-full border rounded-lg p-2 text-sm font-mono"
            autoComplete="off"
          />
        </label>
        <label className="block text-xs font-bold">
          x-seller-token
          <input
            type="password"
            value={sellerToken}
            onChange={(event) => setSellerToken(event.target.value)}
            className="mt-1 w-full border rounded-lg p-2 text-sm font-mono"
            autoComplete="off"
          />
        </label>
        {apiError ? <p className="text-xs font-bold text-red-600">{apiError}</p> : null}
        <button
          type="button"
          disabled={apiBusy}
          onClick={() => void saveApi()}
          className="bg-[#21C25E] text-white text-xs font-bold px-4 py-2 rounded-lg disabled:opacity-60"
        >
          {apiBusy ? "Ligando..." : "Ligar API do PicPay"}
        </button>
      </div>

      <label className="block text-xs font-bold">
        Usuário PicPay (reserva, se a API falhar)
        <input
          value={picpayUser}
          onChange={(event) => {
            setPicpayUser(event.target.value);
            mark({ picpay_user: event.target.value });
          }}
          placeholder="@sualoja ou o link picpay.me"
          className="mt-1 w-full border rounded-lg p-2 text-sm"
        />
      </label>
      <SuccessNotice message={saved ? "Pagamento publicado." : null} />
      <button
        type="button"
        onClick={publish}
        className="bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-lg"
      >
        Salvar
      </button>
    </div>
  );
}

function CouponsTab({ catalog }: { catalog: StoreCatalog }) {
  const [code, setCode] = useState("");
  const [type, setType] = useState<Coupon["type"]>("percent");
  const [value, setValue] = useState("10");
  const [firstOnly, setFirstOnly] = useState(true);
  const coupons = getStoreCoupons(catalog.store.id);

  function add(event: FormEvent) {
    event.preventDefault();
    if (!code.trim()) return;
    saveCoupon({
      id: crypto.randomUUID(),
      store_id: catalog.store.id,
      code: code.trim().toUpperCase(),
      type,
      value: Number(value.replace(",", ".")) || 0,
      first_order_only: firstOnly,
      active: true,
    });
    setCode("");
  }

  return (
    <div className="space-y-3">
      <form onSubmit={add} className="bg-white p-4 rounded-xl border grid gap-2 md:grid-cols-2">
        <input
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
          placeholder="Código (ex: BERTIOGA10)"
          className="border rounded-lg p-2 text-sm md:col-span-2"
        />
        <select
          value={type}
          onChange={(event) => setType(event.target.value as Coupon["type"])}
          className="border rounded-lg p-2 text-sm"
        >
          <option value="percent">Porcentagem</option>
          <option value="fixed">Valor fixo</option>
        </select>
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="10 ou 5,00"
          className="border rounded-lg p-2 text-sm"
        />
        <label className="text-xs font-bold flex items-center gap-2 md:col-span-2">
          <input
            type="checkbox"
            checked={firstOnly}
            onChange={(event) => setFirstOnly(event.target.checked)}
          />
          Só na primeira compra
        </label>
        <button className="md:col-span-2 bg-slate-900 text-white text-xs font-bold py-2 rounded-lg">
          Salvar cupom
        </button>
      </form>
      {coupons.map((coupon) => (
        <div key={coupon.id} className="bg-white border rounded-xl p-3 flex justify-between text-sm">
          <span>
            <strong>{coupon.code}</strong> ·{" "}
            {coupon.type === "percent" ? `${coupon.value}%` : formatCurrency(coupon.value)}
            {coupon.first_order_only ? " · 1ª compra" : ""}
          </span>
          <button
            type="button"
            className="text-xs font-bold text-red-600"
            onClick={() => removeCoupon(coupon.id)}
          >
            Remover
          </button>
        </div>
      ))}
    </div>
  );
}

function StoreReviewsTab({ storeId }: { storeId: string }) {
  const [reviews, setReviews] = useState(() => getStoreReviews(storeId));
  useEffect(() => {
    const load = () => setReviews(getStoreReviews(storeId));
    load();
    return subscribeDemoDb(load);
  }, [storeId]);
  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-500">
        Avaliações que os clientes enviam depois do pedido. Também aparecem na
        página de avaliações do site.
      </p>
      <ReviewsList reviews={reviews} />
    </div>
  );
}
