"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getStoreBySlug, getStoreReviews, subscribeDemoDb } from "@/lib/demo-db";
import { startCatalogPolling } from "@/lib/orders-sync";
import type { Store, StoreReview } from "@/lib/types";
import { ReviewsList } from "./ReviewsList";

export function StoreReviewsPage({ storeSlug }: { storeSlug: string }) {
  const [store, setStore] = useState<Store | null>(null);
  const [reviews, setReviews] = useState<StoreReview[]>([]);

  useEffect(() => {
    const load = () => {
      const current = getStoreBySlug(storeSlug);
      setStore(current);
      if (current) setReviews(getStoreReviews(current.id));
    };
    load();
    const current = getStoreBySlug(storeSlug);
    const stopPoll = current ? startCatalogPolling(current.id, load) : undefined;
    const unsub = subscribeDemoDb(load);
    return () => {
      unsub();
      stopPoll?.();
    };
  }, [storeSlug]);

  if (!store) {
    return <p className="p-6 text-sm text-gray-500 text-center">Carregando avaliações...</p>;
  }

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-4 pb-10">
      <Link href={`/${storeSlug}`} className="text-xs font-bold text-gray-600">
        ← Voltar ao cardápio
      </Link>
      <div>
        <h1 className="text-2xl font-black">Avaliações</h1>
        <p className="text-sm text-gray-500 mt-1">
          O que os clientes acharam da comida e do atendimento da {store.name}.
        </p>
      </div>
      <ReviewsList reviews={reviews} />
    </div>
  );
}
