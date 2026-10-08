import type { OrderWithDetails, Store } from "@/lib/types";

export type PrinterPaperWidth = "80mm" | "58mm";

/** Preferência canônica + aliases legados (print_width / auto_print_on_accept). */
export function storeAutoPrintOrders(store: Pick<Store, "auto_print_orders" | "auto_print_on_accept">) {
  if (typeof store.auto_print_orders === "boolean") return store.auto_print_orders;
  if (typeof store.auto_print_on_accept === "boolean") return store.auto_print_on_accept;
  return false;
}

export function storePrinterPaperWidth(
  store: Pick<Store, "printer_paper_width" | "print_width">,
): PrinterPaperWidth {
  const width = store.printer_paper_width ?? store.print_width;
  return width === "58mm" ? "58mm" : "80mm";
}

export function storePrinterCopies(
  store: Pick<Store, "printer_copies" | "print_copies">,
) {
  const raw = store.printer_copies ?? store.print_copies ?? 1;
  return Math.min(3, Math.max(1, Number(raw) || 1));
}

export function receiptCharWidth(paper: PrinterPaperWidth) {
  return paper === "58mm" ? 32 : 48;
}

/** Normaliza patch da loja mantendo campos novos e legados em sincronia. */
export function syncPrinterSettingsPatch(patch: Partial<Store>): Partial<Store> {
  const next = { ...patch };
  if ("auto_print_orders" in next) {
    next.auto_print_on_accept = next.auto_print_orders;
  } else if ("auto_print_on_accept" in next) {
    next.auto_print_orders = next.auto_print_on_accept;
  }
  if ("printer_paper_width" in next && next.printer_paper_width) {
    next.print_width = next.printer_paper_width;
  } else if ("print_width" in next && next.print_width) {
    next.printer_paper_width = next.print_width;
  }
  if ("printer_copies" in next && typeof next.printer_copies === "number") {
    next.print_copies = next.printer_copies;
  } else if ("print_copies" in next && typeof next.print_copies === "number") {
    next.printer_copies = next.print_copies;
  }
  return next;
}
