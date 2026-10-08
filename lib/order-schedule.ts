import { storePrepMinutes } from "@/lib/order-eta";
import {
  WEEKDAYS,
  getTodaySchedule,
  isWithinWeeklyHours,
  normalizeWeeklyHours,
} from "@/lib/store-hours";
import type { Store, WeekdayId } from "@/lib/types";

const STEP_MINUTES = 30;
const HORIZON_DAYS = 2;
const BRAZIL_OFFSET = "-03:00";

export type ScheduleSlot = {
  iso: string;
  dateKey: string;
  dayLabel: string;
  time: string;
};

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function brazilParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const num = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  const weekday = (parts.find((part) => part.type === "weekday")?.value ?? "mon")
    .slice(0, 3)
    .toLowerCase();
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
  return {
    year: num("year"),
    month: num("month"),
    day: num("day"),
    hour: num("hour"),
    minute: num("minute"),
    weekday: map[weekday] ?? "mon",
  };
}

function ymdFromParts(parts: ReturnType<typeof brazilParts>) {
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

function addDays(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
}

function weekdayOfDate(dateKey: string): WeekdayId {
  return brazilParts(new Date(`${dateKey}T12:00:00${BRAZIL_OFFSET}`)).weekday;
}

function parseClock(value: string) {
  const match = value.match(/(\d{1,2}):(\d{2})/);
  if (!match) return 0;
  return Number(match[1]) * 60 + Number(match[2]);
}

function clockLabel(minutes: number) {
  return `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
}

function slotIso(dateKey: string, minutes: number) {
  return new Date(`${dateKey}T${clockLabel(minutes)}:00${BRAZIL_OFFSET}`).toISOString();
}

function dayLabel(dateKey: string, todayKey: string) {
  const weekday = WEEKDAYS.find((item) => item.id === weekdayOfDate(dateKey));
  const [, month, day] = dateKey.split("-");
  if (dateKey === todayKey) return `Hoje, ${weekday?.short ?? ""} ${day}/${month}`;
  if (dateKey === addDays(todayKey, 1)) return `Amanhã, ${weekday?.short ?? ""} ${day}/${month}`;
  return `${weekday?.label ?? ""} ${day}/${month}`;
}

export function formatScheduleLabel(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function orderIsScheduledUpcoming(
  order: { scheduled_for?: string | null },
  nowMs = Date.now(),
) {
  if (!order.scheduled_for) return false;
  const at = Date.parse(order.scheduled_for);
  return Number.isFinite(at) && at > nowMs + 60_000;
}

export function listScheduleSlots(
  store: Pick<Store, "hours" | "weekly_hours" | "prep_minutes">,
  now = new Date(),
): ScheduleSlot[] {
  const weekly = normalizeWeeklyHours(store);
  const today = brazilParts(now);
  const todayKey = ymdFromParts(today);
  const nowMinutes = today.hour * 60 + today.minute;
  const lead = storePrepMinutes(store);
  const slots: ScheduleSlot[] = [];

  for (let offset = 0; offset < HORIZON_DAYS; offset += 1) {
    const dateKey = addDays(todayKey, offset);
    const weekday = weekdayOfDate(dateKey);
    const row = weekly[weekday];
    if (!row || row.closed) continue;
    const open = parseClock(row.open);
    let close = parseClock(row.close);
    if (close <= open) close += 24 * 60;
    let cursor = open;
    if (offset === 0) {
      cursor = Math.max(cursor, nowMinutes + lead);
      cursor = Math.ceil(cursor / STEP_MINUTES) * STEP_MINUTES;
    }
    for (let minutes = cursor; minutes + STEP_MINUTES <= close; minutes += STEP_MINUTES) {
      const dayMinutes = minutes % (24 * 60);
      const slotDate = minutes >= 24 * 60 ? addDays(dateKey, 1) : dateKey;
      slots.push({
        iso: slotIso(slotDate, dayMinutes),
        dateKey: slotDate,
        dayLabel: dayLabel(slotDate, todayKey),
        time: clockLabel(dayMinutes),
      });
    }
  }
  return slots;
}

export function isValidScheduleSlot(
  store: Pick<Store, "hours" | "weekly_hours" | "prep_minutes">,
  iso: string,
  now = new Date(),
) {
  const at = Date.parse(iso);
  if (!Number.isFinite(at) || at <= now.getTime()) return false;
  return listScheduleSlots(store, now).some(
    (slot) => Math.abs(Date.parse(slot.iso) - at) < 2 * 60_000,
  );
}

export function storeAllowsScheduledOrders(
  store: Pick<
    Store,
    "hours" | "weekly_hours" | "prep_minutes" | "paused_high_demand" | "active"
  >,
) {
  if (store.active === false || store.paused_high_demand) return false;
  return listScheduleSlots(store).length > 0;
}

export function storeCanTakeOrdersNow(
  store: Parameters<typeof isWithinWeeklyHours>[0] & {
    accepting_orders: boolean;
    paused_high_demand?: boolean;
    force_open?: boolean;
  },
) {
  return (
    store.accepting_orders &&
    !store.paused_high_demand &&
    (store.force_open || isWithinWeeklyHours(store))
  );
}

export function nextOpenHint(store: Pick<Store, "hours" | "weekly_hours">) {
  const today = getTodaySchedule(store);
  if (!today.closed) return `Horário de hoje: ${today.open}–${today.close}`;
  return "Confira os próximos dias abertos ao agendar.";
}
