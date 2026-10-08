import Link from "next/link";
import { storeAvailability } from "@/lib/store-hours";
import type { Store } from "@/lib/types";

export function ClosedStoreNotice({
  store,
  storeSlug,
}: {
  store?: Store | null;
  storeSlug: string;
}) {
  const availability = store ? storeAvailability(store) : null;
  return (
    <div className="max-w-4xl mx-auto p-6 bg-white rounded-2xl text-center space-y-3">
      <p className="font-black text-xl text-amber-700">Loja fechada agora</p>
      <p className="text-sm text-gray-600">
        {availability?.reason ||
          "A loja está fechada. Você pode olhar o cardápio e agendar para um horário aberto."}
      </p>
      <Link href={`/${storeSlug}`} className="text-sm font-bold underline inline-block">
        Voltar ao cardápio
      </Link>
    </div>
  );
}
