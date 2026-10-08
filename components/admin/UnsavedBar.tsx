"use client";

import { useEffect } from "react";

export function UnsavedBar({
  dirty,
  onSave,
}: {
  dirty: boolean;
  onSave: () => void;
}) {
  useEffect(() => {
    if (!dirty) return;
    const onLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  if (!dirty) return null;

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 space-y-2">
      <p className="text-sm font-bold text-amber-950">Alterações ainda não publicadas</p>
      <p className="text-xs text-amber-900/80">
        O rascunho fica nesta aba para você não perder o que digitou. O cardápio
        do cliente só muda depois de Salvar. Se sair sem salvar, pode perder o
        que já fez.
      </p>
      <button
        type="button"
        onClick={onSave}
        className="bg-slate-900 text-white text-xs font-bold px-3 py-2 rounded-lg"
      >
        Salvar
      </button>
    </div>
  );
}
