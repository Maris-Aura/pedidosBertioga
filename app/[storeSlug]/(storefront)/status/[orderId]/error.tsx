"use client";

import { useParams } from "next/navigation";
import { ClosedStoreNotice } from "@/components/client/ClosedStoreNotice";

export default function OrderStatusError() {
  const params = useParams<{ storeSlug: string }>();
  return <ClosedStoreNotice storeSlug={params.storeSlug} />;
}
