import { NextRequest, NextResponse } from "next/server";
import { canAccessStore } from "@/lib/auth/access";
import { getRemoteOrder, saveRemoteOrder } from "@/lib/remote-orders";
import { isOrderStatus, type OrderStatus } from "@/lib/types";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const order = await getRemoteOrder(id);
  if (!order) return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  return NextResponse.json({ order });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const order = await getRemoteOrder(id);
  if (!order) return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  if (!(await canAccessStore(request, order.store_id))) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const body = (await request.json()) as {
    status?: OrderStatus;
    courier_id?: string | null;
    cancel_reason?: string | null;
  };
  if (body.status) {
    if (!isOrderStatus(body.status)) {
      return NextResponse.json({ error: "Status inválido." }, { status: 400 });
    }
    if (order.status === "cancelled" && body.status !== "cancelled") {
      return NextResponse.json({ error: "Pedido cancelado não pode voltar ao fluxo." }, { status: 409 });
    }
    order.status = body.status;
    if (body.status === "cancelled") {
      order.cancel_reason = body.cancel_reason?.trim() || order.cancel_reason || "Cancelado pela loja";
      order.cancelled_at = order.cancelled_at ?? new Date().toISOString();
    } else {
      order.cancel_reason = null;
      order.cancelled_at = null;
    }
  }
  if (body.courier_id !== undefined) order.courier_id = body.courier_id;
  await saveRemoteOrder(order);
  return NextResponse.json({ ok: true, order });
}
