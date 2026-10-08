import type { ReactNode } from "react";

export function MercadoPagoMark({ size = 22 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 shrink-0" title="Mercado Pago">
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        aria-hidden
        className="shrink-0"
      >
        <rect width="48" height="48" rx="12" fill="#00B1EA" />
        <text
          x="24"
          y="32"
          textAnchor="middle"
          fill="#fff"
          fontSize="20"
          fontWeight="800"
          fontFamily="Arial, Helvetica, sans-serif"
        >
          mp
        </text>
      </svg>
      <span className="text-[13px] font-black tracking-tight text-[#009EE3] leading-none">
        mercado pago
      </span>
    </span>
  );
}

export function MercadoPagoSecureBanner({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2.5">
      <MercadoPagoMark size={24} />
      <p className="text-sm text-slate-700 min-w-0">{children}</p>
    </div>
  );
}
