import { StoreReviewsPage } from "@/components/client/StoreReviewsPage";

export default async function ReviewsPage({
  params,
}: PageProps<"/[storeSlug]/avaliacoes">) {
  const { storeSlug } = await params;
  return <StoreReviewsPage storeSlug={storeSlug} />;
}
