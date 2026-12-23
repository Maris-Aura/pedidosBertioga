import { NextRequest, NextResponse } from "next/server";
import { canAccessStore } from "@/lib/auth/access";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { orderIsConfirmed } from "@/lib/order-ready";
import { getRemoteOrder, listRemoteOrders, saveRemoteOrder } from "@/lib/remote-orders";
import { isOrderStatus, type OrderWithDetails } from "@/lib/types";

function publicOrder(order: OrderWithDetails) {
  return order;
}

export async function GET(request: NextRequest) {
  const storeId = request.nextUrl.searchParams.get("storeId") ?? "";
  const phone = request.nextUrl.searchParams.get("phone")?.replace(/\D/g, "") ?? "";

  if (!storeId) {
    return NextResponse.json({ error: "Loja obrigatória." }, { status: 400 });
  }

  if (phone) {
    const limited = rateLimit(clientKey(request, "orders-phone"), 20, 10 * 60 * 1000);
    if (!limited.ok) {
      return NextResponse.json({ error: "Muitas consultas. Tente de novo em instantes." }, { status: 429 });
    }
    const listed = await listRemoteOrders(storeId);
    const orders = listed.orders.filter(
      (order) =>
        order.customer_phone.replace(/\D/g, "") === phone && orderIsConfirmed(order),
    );
    return NextResponse.json({ orders });
  }

  if (!(await canAccessStore(request, storeId))) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const listed = await listRemoteOrders(storeId);
  return NextResponse.json({
    orders: listed.orders.filter(orderIsConfirmed),
    remote: listed.remote,
  });
}

export async function POST(request: NextRequest) {
  const limited = rateLimit(clientKey(request, "orders-post"), 40, 10 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json({ error: "Muitos pedidos. Tente de novo em instantes." }, { status: 429 });
  }

  const order = (await request.json()) as OrderWithDetails;
  if (!order?.id || !order.store_id || !order.customer_name || !order.customer_phone) {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  }
  const existing = await getRemoteOrder(order.id);
  if (!existing) {
    return NextResponse.json(
      { error: "Pedidos novos passam pelo checkout." },
      { status: 403 },
    );
  }
  const requestedStatus = isOrderStatus(order.status) ? order.status : existing.status;
  const nextStatus =
    existing.status === "cancelled" && requestedStatus !== "cancelled"
      ? "cancelled"
      : requestedStatus;
  const next: OrderWithDetails = {
    ...existing,
    status: nextStatus,
    courier_id: order.courier_id !== undefined ? order.courier_id : existing.courier_id,
    cancel_reason:
      nextStatus === "cancelled"
        ? (order.cancel_reason ?? existing.cancel_reason ?? "Cancelado pela loja")
        : null,
    cancelled_at:
      nextStatus === "cancelled"
        ? (order.cancelled_at ?? existing.cancelled_at ?? new Date().toISOString())
        : null,
  };
  const result = await saveRemoteOrder(publicOrder(next));
  return NextResponse.json({ ok: true, remote: result.remote, order: next });
}
