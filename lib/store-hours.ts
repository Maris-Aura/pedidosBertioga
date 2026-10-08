import type { DaySchedule, Store, WeekdayId, WeeklyHours } from "@/lib/types";

export const WEEKDAYS: { id: WeekdayId; label: string; short: string }[] = [
  { id: "sun", label: "Domingo", short: "Dom" },
  { id: "mon", label: "Segunda", short: "Seg" },
  { id: "tue", label: "Terça", short: "Ter" },
  { id: "wed", label: "Quarta", short: "Qua" },
  { id: "thu", label: "Quinta", short: "Qui" },
  { id: "fri", label: "Sexta", short: "Sex" },
  { id: "sat", label: "Sábado", short: "Sáb" },
];

function brazilNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const weekday = parts.find((part) => part.type === "weekday")?.value ?? "";
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
  const raw = weekday.slice(0, 3).toLowerCase();
  const map: Record<string, WeekdayId> = {
    sun: "sun",
    dom: "sun",
    mon: "mon",
    seg: "mon",
    tue: "tue",
    ter: "tue",
    wed: "wed",
    qua: "wed",
    thu: "thu",
    qui: "thu",
    fri: "fri",
    sex: "fri",
    sat: "sat",
    sáb: "sat",
    sab: "sat",
  };
  const day = map[raw] ?? "mon";
  return { minutes: hour * 60 + minute, sunday: day === "sun", weekday: day };
}

export function parseHoursRange(hours: string) {
  const match = hours.match(/(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return {
    start: Number(match[1]) * 60 + Number(match[2]),
    end: Number(match[3]) * 60 + Number(match[4]),
  };
}

export function normalizeClock(value: string) {
  const match = String(value).match(/^(\d{1,2}):(\d{2})/);
  if (!match) return "11:00";
  const hour = Math.min(23, Math.max(0, Number(match[1])));
  const minute = Math.min(59, Math.max(0, Number(match[2])));
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function minutesToTime(value: number) {
  const hour = Math.floor(value / 60) % 24;
  const minute = value % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function defaultWeeklyHours(hours = "11:00–22:00"): WeeklyHours {
  const range = parseHoursRange(hours);
  const open = range ? minutesToTime(range.start) : "11:00";
  const close = range ? minutesToTime(range.end) : "22:00";
  return Object.fromEntries(
    WEEKDAYS.map((day) => [day.id, { closed: false, open, close }]),
  ) as WeeklyHours;
}

export function primaryHoursRange(weekly: WeeklyHours) {
  const openDay = WEEKDAYS.map((day) => weekly[day.id]).find((row) => row && !row.closed);
  if (!openDay) return "00:00–00:00";
  return `${normalizeClock(openDay.open)}–${normalizeClock(openDay.close)}`;
}

export function normalizeWeeklyHours(
  store: Pick<Store, "hours" | "weekly_hours">,
): WeeklyHours {
  const base = defaultWeeklyHours(store.hours);
  if (!store.weekly_hours) return base;
  for (const day of WEEKDAYS) {
    const row = store.weekly_hours[day.id];
    if (!row) continue;
    base[day.id] = {
      closed: Boolean(row.closed),
      open: normalizeClock(row.open || base[day.id].open),
      close: normalizeClock(row.close || base[day.id].close),
    };
  }
  return base;
}

export function formatHoursSummary(store: Pick<Store, "hours" | "weekly_hours">) {
  const weekly = normalizeWeeklyHours(store);
  const groups = new Map<string, string[]>();
  for (const day of WEEKDAYS) {
    const row = weekly[day.id];
    const key = row.closed ? "closed" : `${row.open}–${row.close}`;
    groups.set(key, [...(groups.get(key) ?? []), day.short]);
  }
  return [...groups.entries()]
    .map(([key, days]) =>
      key === "closed" ? `Fecha ${days.join(", ")}` : `${days.join(", ")} ${key}`,
    )
    .join(" · ");
}

export function getTodaySchedule(
  store: Pick<Store, "hours" | "weekly_hours">,
  now = new Date(),
): DaySchedule & { weekday: WeekdayId } {
  const weekly = normalizeWeeklyHours(store);
  const weekday = brazilNow(now).weekday;
  return { ...weekly[weekday], weekday };
}

export function todayHoursLabel(store: Pick<Store, "hours" | "weekly_hours">, now = new Date()) {
  const today = getTodaySchedule(store, now);
  if (today.closed) return "Fecha hoje";
  return `Hoje ${today.open}–${today.close}`;
}

export function isWithinOpeningHours(hours: string, now = new Date()) {
  const range = parseHoursRange(hours);
  if (!range) return true;
  const { minutes } = brazilNow(now);
  if (range.end >= range.start) {
    return minutes >= range.start && minutes < range.end;
  }
  return minutes >= range.start || minutes < range.end;
}

export function isWithinWeeklyHours(
  store: Pick<Store, "hours" | "weekly_hours">,
  now = new Date(),
) {
  const today = getTodaySchedule(store, now);
  if (today.closed) return false;
  return isWithinOpeningHours(`${today.open}–${today.close}`, now);
}

type StoreOpenFlags = Pick<
  Store,
  "accepting_orders" | "paused_high_demand" | "hours" | "weekly_hours" | "force_open"
>;

export function storeIsReceivingOrders(store: StoreOpenFlags) {
  return Boolean(
    store.accepting_orders &&
      !store.paused_high_demand &&
      (store.force_open || isWithinWeeklyHours(store)),
  );
}

export function storeAvailability(store: StoreOpenFlags) {
  if (!store.accepting_orders) {
    return {
      receiving: false,
      label: "Fechada",
      reason:
        "A loja está fechada agora. Você pode montar o pedido e agendar para um dia e horário em que estaremos abertos.",
    };
  }
  if (store.paused_high_demand) {
    return {
      receiving: false,
      label: "Pausada",
      reason: "Pausada por alta demanda. Tente novamente em alguns minutos.",
    };
  }
  if (store.force_open) {
    return {
      receiving: true,
      label: isWithinWeeklyHours(store) ? "Aberta" : "Aberta agora",
      reason: null as string | null,
    };
  }
  const today = getTodaySchedule(store);
  if (today.closed) {
    return {
      receiving: false,
      label: "Fechada",
      reason: "A loja não abre hoje. Agende para outro dia em que estivermos abertos.",
    };
  }
  if (!isWithinOpeningHours(`${today.open}–${today.close}`)) {
    return {
      receiving: false,
      label: "Fechada",
      reason: `Fora do horário (hoje ${today.open}–${today.close}). Agende para um horário em que estivermos abertos.`,
    };
  }
  return { receiving: true, label: "Aberta", reason: null as string | null };
}

export function adminStoreStatus(store: StoreOpenFlags) {
  const availability = storeAvailability(store);
  if (availability.receiving) {
    if (store.force_open && !isWithinWeeklyHours(store)) {
      return { receiving: true, label: "Aberta fora do horário", tone: "open" as const };
    }
    return { receiving: true, label: "Loja aberta", tone: "open" as const };
  }
  if (store.paused_high_demand) {
    return { receiving: false, label: "Pausada", tone: "pause" as const };
  }
  return { receiving: false, label: "Loja fechada", tone: "closed" as const };
}

export function extraDeliveryFees(
  store: Pick<Store, "extra_sunday_fee" | "extra_night_fee" | "night_starts_at">,
  now = new Date(),
) {
  const clock = brazilNow(now);
  const nightMatch = (store.night_starts_at || "22:00").match(/(\d{1,2}):(\d{2})/);
  const nightStarts = nightMatch
    ? Number(nightMatch[1]) * 60 + Number(nightMatch[2])
    : 22 * 60;
  const sunday = clock.sunday ? store.extra_sunday_fee ?? 0 : 0;
  const night = clock.minutes >= nightStarts ? store.extra_night_fee ?? 0 : 0;
  return { sunday, night, total: sunday + night };
}
