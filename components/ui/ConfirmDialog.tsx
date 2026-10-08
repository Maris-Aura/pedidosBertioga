import type { ReactNode } from "react";

export function ConfirmDialog({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[80] bg-black/45 flex items-end sm:items-center justify-center p-4">
      <button type="button" className="absolute inset-0" aria-label="Fechar" onClick={onClose} />
      <div className="relative bg-white rounded-2xl p-5 w-full max-w-sm space-y-3 shadow-xl">
        <h2 className="font-black text-lg text-slate-900">{title}</h2>
        {children}
      </div>
    </div>
  );
}
