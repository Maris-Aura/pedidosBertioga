import { MessageCircle } from "lucide-react";
import { whatsappLink } from "@/lib/format";
import type { Store } from "@/lib/types";

export function StoreWhatsAppButton({
  store,
  message,
  children,
  tone = "primary",
}: {
  store: Store;
  message: string;
  children: string;
  tone?: "primary" | "secondary";
}) {
  if (!store.whatsapp) return null;

  return (
    <a
      href={whatsappLink(store.whatsapp, message)}
      target="_blank"
      rel="noreferrer"
      className={`w-full font-bold text-sm py-3 rounded-xl flex items-center justify-center gap-2 ${
        tone === "secondary"
          ? "bg-white border border-emerald-600 text-emerald-700 hover:bg-emerald-50"
          : "bg-emerald-600 hover:bg-emerald-500 text-white"
      }`}
    >
      <MessageCircle className="size-4" />
      {children}
    </a>
  );
}
