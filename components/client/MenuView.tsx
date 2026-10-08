"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useCart } from "@/context/CartContext";
import { getStoreCatalog, getStoreReviews, subscribeDemoDb } from "@/lib/demo-db";
import { storeAvailability, todayHoursLabel } from "@/lib/store-hours";
import { storeAllowsScheduledOrders } from "@/lib/order-schedule";
import type { CatalogProduct, StoreCatalog } from "@/lib/types";
import { productIsSoldOut } from "@/lib/product-stock";
import { contrastText } from "@/lib/format";
import { ProductPrice } from "@/components/ui/ProductPrice";
import { ProductModal } from "./ProductModal";
import { CartBar } from "./CartBar";
import { Plus, Search, Star } from "lucide-react";

export function MenuView({ storeSlug }: { storeSlug: string }) {
  const { store } = useCart();
  const [catalog, setCatalog] = useState<StoreCatalog | null>(null);
  const [selected, setSelected] = useState<CatalogProduct | null>(null);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("all");

  useEffect(() => {
    const load = () => setCatalog(getStoreCatalog(storeSlug, { includeSoldOut: true }));
    load();
    return subscribeDemoDb(load);
  }, [storeSlug]);

  const grouped = useMemo(() => {
    if (!catalog) return [];
    const term = query.trim().toLowerCase();
    return catalog.categories
      .filter((category) => tab === "all" || category.id === tab)
      .map((category) => ({
        category,
        products: catalog.products.filter((product) => {
          if (product.category_id !== category.id) return false;
          if (!term) return true;
          return (
            product.name.toLowerCase().includes(term) ||
            product.description.toLowerCase().includes(term)
          );
        }),
      }))
      .filter((group) => group.products.length > 0);
  }, [catalog, query, tab]);

  if (!catalog) {
    return (
      <div className="max-w-4xl mx-auto p-6 text-center text-sm text-gray-500">
        Carregando cardápio...
      </div>
    );
  }

  const ink = contrastText(store.primary_color);
  const availability = storeAvailability(store);
  const open = availability.receiving;
  const canOrder = open || storeAllowsScheduledOrders(store);
  const reviews = getStoreReviews(store.id);
  const reviewAvg =
    reviews.length > 0
      ? reviews.reduce(
          (sum, item) => sum + (item.food_rating + item.service_rating) / 2,
          0,
        ) / reviews.length
      : 0;
  const reviewHint = reviews.length
    ? `${reviewAvg.toFixed(1)} · ${reviews.length} avaliação${reviews.length === 1 ? "" : "ões"}`
    : "Avaliações da loja";

  return (
    <div>
      <section className="relative h-44 sm:h-56 overflow-hidden">
        {store.cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={store.cover_url}
            alt=""
            className="absolute inset-0 size-full object-cover"
            style={{ objectPosition: `center ${store.cover_position ?? 50}%` }}
          />
        ) : (
          <div className="absolute inset-0" style={{ backgroundColor: store.primary_color }} />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/20 to-transparent" />
        <div className="absolute bottom-0 inset-x-0 p-5 max-w-4xl mx-auto">
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide px-2.5 py-1 rounded-full mb-2 ${
              open ? "bg-emerald-500 text-white" : "bg-red-600 text-white"
            }`}
          >
            <span className="size-1.5 rounded-full bg-white" />
            {open ? "Aberta agora" : availability.label}
          </span>
          <p className="text-[11px] tracking-[0.18em] uppercase text-white/70">Bertioga</p>
          <h1 className="text-2xl font-semibold text-white">{store.name}</h1>
          <p className="text-sm text-white/80 mt-1">{todayHoursLabel(store)}</p>
        </div>
      </section>

      <div className="max-w-4xl mx-auto px-4 pb-36 space-y-6 -mt-3 relative">
        {!open ? (
          <div className="rounded-2xl px-4 py-3.5 bg-amber-600 text-white shadow-md">
            <p className="font-black text-sm uppercase tracking-wide">Loja fechada agora</p>
            <p className="text-sm text-white/90 mt-0.5">{availability.reason}</p>
          </div>
        ) : null}

        <Link
          href={`/${storeSlug}/avaliacoes`}
          className="inline-flex items-center gap-1.5 bg-white shadow-sm rounded-full px-3 py-1.5 text-xs font-semibold text-slate-700"
        >
          <Star className="size-3.5 fill-amber-400 text-amber-400" />
          {reviewHint}
        </Link>

        <label className="block relative">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar"
            className="w-full border-0 shadow-sm rounded-2xl bg-white pl-9 pr-3 py-3 text-sm outline-none focus:ring-2 store-ring"
          />
        </label>

        {catalog.categories.length > 0 ? (
          <nav className="sticky top-14 z-40 mx-0 px-0 py-2 bg-[#f6f4f1]/90 backdrop-blur overflow-x-auto overscroll-x-contain">
            <div className="flex gap-2 min-w-max">
              <button
                type="button"
                onClick={() => setTab("all")}
                className={`text-xs font-bold px-3 py-1.5 rounded-full whitespace-nowrap ${
                  tab === "all"
                    ? "text-white shadow-sm"
                    : "bg-white shadow-sm text-slate-700"
                }`}
                style={tab === "all" ? { backgroundColor: store.primary_color, color: ink } : undefined}
              >
                Todos
              </button>
              {catalog.categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setTab(category.id)}
                  className={`text-xs font-bold px-3 py-1.5 rounded-full whitespace-nowrap ${
                    tab === category.id
                      ? "text-white shadow-sm"
                      : "bg-white shadow-sm text-slate-700"
                  }`}
                  style={
                    tab === category.id
                      ? { backgroundColor: store.primary_color, color: ink }
                      : undefined
                  }
                >
                  {category.name}
                </button>
              ))}
            </div>
          </nav>
        ) : null}

        {grouped.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-8">Nenhum item encontrado.</p>
        ) : null}

        {grouped.map(({ category, products }) => (
          <section key={category.id} id={`cat-${category.id}`} className="space-y-3">
            <h2 className="text-sm font-semibold tracking-wide uppercase text-slate-500">
              {category.name}
            </h2>
            <div
              className={
                store.menu_layout === "grid"
                  ? "grid grid-cols-2 gap-2"
                  : "space-y-2"
              }
            >
              {products.map((product) =>
                store.menu_layout === "grid" ? (
                  <article
                    key={product.id}
                    className="bg-white rounded-2xl shadow-sm overflow-hidden flex flex-col"
                  >
                    {product.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.image_url}
                        alt=""
                        className="w-full h-28 object-cover"
                      />
                    ) : (
                      <div
                        className="w-full h-28"
                        style={{ backgroundColor: store.primary_color, opacity: 0.2 }}
                      />
                    )}
                    <div className="p-2.5 flex-1 flex flex-col">
                      <h3 className="font-semibold text-sm leading-tight">
                        {product.name}
                        {productIsSoldOut(product) ? (
                          <span className="ml-1 text-[10px] font-black uppercase text-amber-700">
                            Esgotado
                          </span>
                        ) : null}
                      </h3>
                      <p className="text-[11px] text-gray-500 mt-0.5 line-clamp-2">
                        {product.description}
                      </p>
                      <div className="mt-auto pt-2 flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-slate-900">
                          <ProductPrice product={product} />
                        </span>
                        <button
                          type="button"
                          disabled={!canOrder || productIsSoldOut(product)}
                          onClick={() => setSelected(product)}
                          className="size-8 rounded-full text-sm font-bold shrink-0 inline-flex items-center justify-center disabled:opacity-40"
                          style={{ backgroundColor: store.primary_color, color: ink }}
                        >
                          <Plus className="size-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                ) : (
                  <article
                    key={product.id}
                    className="bg-white rounded-2xl shadow-sm overflow-hidden flex gap-3"
                  >
                    {product.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.image_url}
                        alt=""
                        className="w-[5.5rem] h-[5.5rem] object-cover shrink-0"
                      />
                    ) : (
                      <div
                        className="w-[5.5rem] h-[5.5rem] shrink-0"
                        style={{ backgroundColor: store.primary_color, opacity: 0.2 }}
                      />
                    )}
                    <div className="py-3 pr-3 flex-1 min-w-0 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-semibold text-[15px] leading-tight">
                          {product.name}
                          {productIsSoldOut(product) ? (
                            <span className="ml-1 text-[10px] font-black uppercase text-amber-700">
                              Esgotado
                            </span>
                          ) : null}
                        </h3>
                        <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">
                          {product.description}
                        </p>
                        <span className="font-semibold text-sm mt-1.5 block text-slate-900">
                          <ProductPrice product={product} />
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={!canOrder || productIsSoldOut(product)}
                        onClick={() => setSelected(product)}
                        className="self-center size-9 rounded-full text-sm font-bold shrink-0 inline-flex items-center justify-center disabled:opacity-40"
                        style={{ backgroundColor: store.primary_color, color: ink }}
                      >
                        <Plus className="size-4" />
                      </button>
                    </div>
                  </article>
                ),
              )}
            </div>
          </section>
        ))}

        {selected ? (
          <ProductModal
            product={selected}
            categoryName={
              catalog.categories.find((category) => category.id === selected.category_id)
                ?.name
            }
            onClose={() => setSelected(null)}
          />
        ) : null}

        <CartBar storeSlug={storeSlug} />
      </div>
    </div>
  );
}
