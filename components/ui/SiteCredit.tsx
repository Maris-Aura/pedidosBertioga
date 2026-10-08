import { SITE_NAME } from "@/lib/site";

export function SiteCredit() {
  return (
    <p className="text-xs text-muted-foreground text-center whitespace-nowrap px-4 py-3">
      © 2026 {SITE_NAME} • Plataforma desenvolvida por Maria Paula Ribeiro
    </p>
  );
}
