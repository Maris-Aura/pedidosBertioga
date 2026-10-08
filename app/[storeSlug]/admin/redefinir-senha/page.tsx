import { Suspense } from "react";
import { AdminResetPasswordForm } from "@/components/admin/AdminResetPasswordForm";

export default async function AdminResetPasswordPage({
  params,
}: PageProps<"/[storeSlug]/admin/redefinir-senha">) {
  const { storeSlug } = await params;
  return (
    <Suspense fallback={<p className="text-center mt-16 text-sm">Carregando...</p>}>
      <AdminResetPasswordForm storeSlug={storeSlug} />
    </Suspense>
  );
}
