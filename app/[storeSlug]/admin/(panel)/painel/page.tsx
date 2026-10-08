import { KitchenSettings } from "@/components/admin/KitchenSettings";

export default async function AdminKitchenPage({
  params,
}: PageProps<"/[storeSlug]/admin/painel">) {
  const { storeSlug } = await params;
  return <KitchenSettings storeSlug={storeSlug} />;
}
