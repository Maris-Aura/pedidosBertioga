import { formatDateTime } from "@/lib/format";
import type { StoreReview } from "@/lib/types";

function Stars({ value }: { value: number }) {
  return (
    <span className="text-amber-500 tracking-tight" aria-label={`${value} de 5`}>
      {"★".repeat(value)}
      <span className="text-slate-300">{"★".repeat(5 - value)}</span>
    </span>
  );
}

export function ReviewsList({ reviews }: { reviews: StoreReview[] }) {
  if (reviews.length === 0) {
    return (
      <p className="text-sm text-gray-500 text-center py-8">
        Ainda não há avaliações nesta loja.
      </p>
    );
  }

  const foodAvg =
    reviews.reduce((sum, item) => sum + item.food_rating, 0) / reviews.length;
  const serviceAvg =
    reviews.reduce((sum, item) => sum + item.service_rating, 0) / reviews.length;

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-2xl border p-4 grid grid-cols-2 gap-3 text-center">
        <div>
          <p className="text-[11px] font-bold uppercase text-gray-500">Comida</p>
          <p className="text-2xl font-black">{foodAvg.toFixed(1)}</p>
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase text-gray-500">Atendimento</p>
          <p className="text-2xl font-black">{serviceAvg.toFixed(1)}</p>
        </div>
      </div>
      {reviews.map((review) => (
        <article key={review.id} className="bg-white rounded-2xl border p-4 space-y-1.5">
          <div className="flex justify-between gap-2">
            <p className="font-bold text-sm">{review.customer_name}</p>
            <p className="text-[11px] text-gray-500">{formatDateTime(review.created_at)}</p>
          </div>
          <p className="text-xs text-slate-600">
            Comida <Stars value={review.food_rating} /> · Atendimento{" "}
            <Stars value={review.service_rating} />
          </p>
          {review.comment ? (
            <p className="text-sm text-slate-800">{review.comment}</p>
          ) : null}
        </article>
      ))}
    </div>
  );
}
