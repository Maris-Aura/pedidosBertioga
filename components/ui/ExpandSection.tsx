"use client";

import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export function ExpandSection({
  title,
  hint,
  badge,
  open,
  onToggle,
  nested = false,
  children,
}: {
  title: string;
  hint?: string;
  badge?: string;
  open: boolean;
  onToggle: () => void;
  nested?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={`overflow-hidden ${
        nested ? "bg-slate-50 border rounded-xl" : "bg-white border rounded-2xl"
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        className={`w-full flex items-center gap-3 text-left ${nested ? "px-3 py-2.5" : "px-4 py-3"}`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm">{title}</span>
            {badge ? (
              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                {badge}
              </span>
            ) : null}
          </div>
          {hint ? <p className="text-[11px] text-gray-500 mt-0.5">{hint}</p> : null}
        </div>
        <ChevronDown
          className={`size-4 text-slate-400 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open ? (
        <div className={`space-y-3 border-t ${nested ? "px-3 pb-3" : "px-4 pb-4"}`}>
          {children}
        </div>
      ) : null}
    </section>
  );
}
