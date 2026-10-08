"use client";

import { formatThermalReceipt } from "@/lib/thermal-receipt";
import type { OrderWithDetails, Store } from "@/lib/types";
import type { PrinterPaperWidth } from "@/lib/store-printer";

export function ThermalReceipt({
  store,
  order,
  width = "80mm",
  copies = 1,
}: {
  store: Store;
  order: OrderWithDetails;
  width?: PrinterPaperWidth;
  copies?: number;
}) {
  const text = formatThermalReceipt(store, order, width);
  const count = Math.min(3, Math.max(1, copies));

  return (
    <div id="printable-receipt" className="hidden print:block">
      {Array.from({ length: count }, (_, index) => (
        <pre
          key={`${order.id}-${index}`}
          className={`font-mono text-black whitespace-pre leading-tight p-1 ${
            index < count - 1 ? "thermal-copy-break" : ""
          }`}
          style={{
            width,
            maxWidth: width,
            fontSize: width === "58mm" ? "10px" : "11px",
          }}
        >
          {text}
        </pre>
      ))}
    </div>
  );
}
