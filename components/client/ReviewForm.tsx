"use client";

import { useState } from "react";
import Link from "next/link";
import { getReviewByOrder, saveReview } from "@/lib/demo-db";
import type { OrderWithDetails, Store } from "@/lib/types";

function StarRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="text-sm font-bold text-slate-700 mb-1">{label}</div>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => onChange(star)}
            className={`size-9 rounded-lg text-lg font-black ${
              star <= value ? "bg-amber-400 text-slate-950" : "bg-slate-100 text-slate-400"
            }`}
            aria-label={`${star} estrela${star > 1 ? "s" : ""}`}
          >
            ★
          </button>
        ))}
      </div>
    </div>
  );
}

export function ReviewForm({
  store,
  order,
}: {
  store: Store;
  order: OrderWithDetails;
}) {
  const existing = getReviewByOrder(order.id);
  const [food, setFood] = useState(existing?.food_rating ?? 5);
  const [service, setService] = useState(existing?.service_rating ?? 5);
  const [comment, setComment] = useState(existing?.comment ?? "");
  const [done, setDone] = useState(Boolean(existing));

  if (order.status !== "delivered") return null;

  if (done) {
    return (
      <div className="text-left rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
        <p className="font-bold text-sm text-emerald-900">Obrigado pela avaliação</p>
        <p className="text-xs text-emerald-800 mt-1">
          Sua opinião ficou salva na página de avaliações da loja.
        </p>
        <Link
          href={`/${store.slug}/avaliacoes`}
          className="text-xs font-bold underline text-emerald-900 mt-2 inline-block"
        >
          Ver avaliações
        </Link>
      </div>
    );
  }

  return (
    <form
      className="text-left rounded-xl border px-4 py-4 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        saveReview({
          store_id: store.id,
          order_id: order.id,
          customer_name: order.customer_name,
          food_rating: food,
          service_rating: service,
          comment,
        });
        setDone(true);
      }}
    >
      <div>
        <p className="font-bold text-sm text-slate-800">Como foi seu pedido?</p>
        <p className="text-xs text-gray-500 mt-0.5">
          Avalie o atendimento e a comida. Fica visível na loja.
        </p>
      </div>
      <StarRow label="Comida" value={food} onChange={setFood} />
      <StarRow label="Atendimento" value={service} onChange={setService} />
      <label className="block text-sm font-bold text-slate-700">
        Comentário
        <textarea
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          rows={3}
          placeholder="Pode escrever o que quiser"
          className="mt-1 w-full border rounded-lg p-2 text-sm font-normal"
        />
      </label>
      <button
        type="submit"
        className="w-full font-black text-sm py-2.5 rounded-xl text-slate-950"
        style={{ backgroundColor: store.primary_color }}
      >
        Enviar avaliação
      </button>
    </form>
  );
}
