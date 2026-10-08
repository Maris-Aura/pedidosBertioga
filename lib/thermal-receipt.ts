import {
  formatCurrency,
  formatDateTime,
  orderNumberLabel,
  paymentLine,
} from "@/lib/format";
import type { OrderWithDetails, Store } from "@/lib/types";
import {
  receiptCharWidth,
  type PrinterPaperWidth,
} from "@/lib/store-printer";

function stripAccents(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** Texto seguro para térmica (ASCII + acentos comuns simplificados). */
export function thermalSafe(value: string) {
  return stripAccents(value)
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function wrapThermal(text: string, width: number): string[] {
  const clean = thermalSafe(text);
  if (!clean) return [""];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= width) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    if (word.length <= width) {
      current = word;
      continue;
    }
    for (let i = 0; i < word.length; i += width) {
      const chunk = word.slice(i, i + width);
      if (i + width < word.length) lines.push(chunk);
      else current = chunk;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

export function centerThermal(text: string, width: number) {
  const clean = thermalSafe(text).slice(0, width);
  const pad = Math.max(0, Math.floor((width - clean.length) / 2));
  return `${" ".repeat(pad)}${clean}`.slice(0, width);
}

export function ruleThermal(width: number, char = "-") {
  return char.repeat(width);
}

export function columnsThermal(left: string, right: string, width: number) {
  const rightClean = thermalSafe(right);
  const leftMax = Math.max(0, width - rightClean.length - 1);
  const leftClean = thermalSafe(left).slice(0, leftMax);
  const gap = Math.max(1, width - leftClean.length - rightClean.length);
  return `${leftClean}${" ".repeat(gap)}${rightClean}`;
}

function orderTypeLabel(order: OrderWithDetails) {
  if (order.order_type === "delivery") return "DELIVERY";
  if (order.order_type === "pickup") return "RETIRADA";
  return "PEDIDO";
}

/**
 * Formata o pedido em texto monoespaçado para impressora térmica ESC/POS / window.print.
 * 58mm → 32 colunas · 80mm → 48 colunas.
 */
export function formatThermalReceipt(
  store: Store,
  order: OrderWithDetails,
  paper: PrinterPaperWidth = "80mm",
): string {
  const width = receiptCharWidth(paper);
  const lines: string[] = [];
  const push = (...parts: string[]) => {
    for (const part of parts) lines.push(...wrapThermal(part, width));
  };
  const pushRaw = (...parts: string[]) => {
    lines.push(...parts);
  };

  pushRaw(centerThermal(store.name, width));
  if (store.cnpj) push(`CNPJ ${store.cnpj}`);
  pushRaw(centerThermal(`PEDIDO #${orderNumberLabel(order)}`, width));
  push(formatDateTime(order.created_at));
  {
    const prep = store.prep_minutes || 25;
    const delivery =
      order.order_type === "delivery"
        ? Math.max(0, Number(order.neighborhood?.delivery_minutes) || 20)
        : 0;
    const total = prep + delivery;
    if (order.order_type === "delivery") {
      push(`Previsao ~${total} min (${prep}+${delivery})`);
    } else {
      push(`Previsao preparo ~${prep} min`);
    }
  }
  pushRaw(ruleThermal(width));

  push(`TIPO: ${orderTypeLabel(order)}`);
  if (order.scheduled_for) {
    push(`AGENDADO: ${formatDateTime(order.scheduled_for)}`);
  }
  push(`CLIENTE: ${order.customer_name}`);
  push(`TEL: ${order.customer_phone}`);

  if (order.order_type === "delivery") {
    const address = [
      order.address,
      order.neighborhood?.name ? `Bairro: ${order.neighborhood.name}` : null,
    ]
      .filter(Boolean)
      .join(" - ");
    if (address) push(`END: ${address}`);
  } else {
    push("END: Retirada na loja");
  }

  pushRaw(ruleThermal(width));
  pushRaw(centerThermal("ITENS", width));

  for (const item of order.items) {
    const title = `${item.quantity}x ${item.product_name}`;
    const price = formatCurrency(item.unit_price * item.quantity);
    pushRaw(columnsThermal(title, price, width));
    for (const option of item.options_selected_json) {
      push(`  + ${option.name}`);
    }
    if (item.observation) push(`  Obs: ${item.observation}`);
  }

  pushRaw(ruleThermal(width));

  const deliveryFee = order.neighborhood?.delivery_fee ?? 0;
  if (order.order_type === "delivery" && deliveryFee > 0) {
    pushRaw(columnsThermal("Taxa entrega", formatCurrency(deliveryFee), width));
  }
  if (order.discount && order.discount > 0) {
    pushRaw(columnsThermal("Desconto", `-${formatCurrency(order.discount)}`, width));
  }
  pushRaw(columnsThermal("TOTAL", formatCurrency(order.total_amount), width));
  push(`PAGAMENTO: ${paymentLine(order)}`);
  if (order.payment_method === "cash" && order.change_for) {
    push(`TROCO PARA: ${formatCurrency(order.change_for)}`);
  }
  if (order.notes) {
    pushRaw(ruleThermal(width));
    push(`OBS: ${order.notes}`);
  }

  pushRaw(ruleThermal(width));
  pushRaw(centerThermal("Obrigado!", width));
  pushRaw("");
  pushRaw("");

  return lines.map((line) => line.slice(0, width).padEnd(width)).join("\n");
}

export function formatThermalReceiptCopies(
  store: Store,
  order: OrderWithDetails,
  paper: PrinterPaperWidth,
  copies: number,
) {
  const body = formatThermalReceipt(store, order, paper);
  const count = Math.min(3, Math.max(1, copies));
  return Array.from({ length: count }, () => body).join("\n\n");
}
