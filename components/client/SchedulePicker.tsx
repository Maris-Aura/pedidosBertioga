"use client";

import { useMemo } from "react";
import {
  formatScheduleLabel,
  listScheduleSlots,
  type ScheduleSlot,
} from "@/lib/order-schedule";
import type { Store } from "@/lib/types";

export function SchedulePicker({
  store,
  value,
  required,
  allowNow,
  onChange,
}: {
  store: Store;
  value: string | null;
  required: boolean;
  allowNow: boolean;
  onChange: (iso: string | null) => void;
}) {
  const slots = useMemo(() => listScheduleSlots(store), [store]);
  const groups = useMemo(() => {
    const map = new Map<string, ScheduleSlot[]>();
    for (const slot of slots) {
      map.set(slot.dayLabel, [...(map.get(slot.dayLabel) ?? []), slot]);
    }
    return [...map.entries()];
  }, [slots]);

  const selectedDay = slots.find((slot) => slot.iso === value)?.dayLabel ?? groups[0]?.[0] ?? "";
  const daySlots = groups.find(([label]) => label === selectedDay)?.[1] ?? [];

  if (slots.length === 0) {
    return (
      <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
        Não há horários abertos nos próximos dias para agendar.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {allowNow ? (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onChange(null)}
            className={`flex-1 text-xs font-bold px-3 py-2 rounded-lg border ${
              !value ? "bg-slate-900 text-white border-slate-900" : "bg-white"
            }`}
          >
            Agora
          </button>
          <button
            type="button"
            onClick={() => onChange(value || slots[0].iso)}
            className={`flex-1 text-xs font-bold px-3 py-2 rounded-lg border ${
              value ? "bg-slate-900 text-white border-slate-900" : "bg-white"
            }`}
          >
            Agendar
          </button>
        </div>
      ) : (
        <p className="text-sm text-slate-600">
          {required
            ? "A loja está fechada. Escolha o dia e o horário em que queremos entregar ou deixar pronto."
            : "Escolha o dia e o horário."}
        </p>
      )}

      {value || required ? (
        <>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {groups.map(([label]) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  const first = groups.find(([name]) => name === label)?.[1][0];
                  if (first) onChange(first.iso);
                }}
                className={`shrink-0 text-[11px] font-bold px-3 py-1.5 rounded-full border ${
                  selectedDay === label
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-700"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
            {daySlots.map((slot) => (
              <button
                key={slot.iso}
                type="button"
                onClick={() => onChange(slot.iso)}
                className={`text-xs font-bold py-2 rounded-lg border ${
                  value === slot.iso
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white"
                }`}
              >
                {slot.time}
              </button>
            ))}
          </div>
          {value ? (
            <p className="text-sm font-bold text-emerald-800">
              Pedido agendado para {formatScheduleLabel(value)}
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
