import { useSyncExternalStore } from "react";

type Listener = () => void;

let currentTime: number | null = null;
let interval: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<Listener>();

function notifyTimeChange() {
  currentTime = Date.now();
  listeners.forEach((listener) => listener());
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  if (listeners.size === 1) {
    notifyTimeChange();
    interval = setInterval(notifyTimeChange, 30_000);
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && interval) {
      clearInterval(interval);
      interval = null;
    }
  };
}

function getSnapshot() {
  return currentTime;
}

function getServerSnapshot() {
  return null;
}

export function useCurrentTime() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export interface WeekDaySlot {
  date: Date;
  label: string;
  dayIndex: number; // 0 = Mon .. 4 = Fri
  isToday: boolean;
  dateKey: string;
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getCurrentWeekDays(nowMs: number): WeekDaySlot[] {
  const now = new Date(nowMs);
  const todayKey = toLocalDateKey(now);
  // Shift JS getDay() (0=Sun..6=Sat) so Monday is offset 0
  const jsDay = now.getDay();
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);

  return Array.from({ length: 5 }, (_, idx) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
    const weekday = d.toLocaleDateString("en-US", { weekday: "short" });
    return {
      date: d,
      label: `${weekday} ${d.getDate()}`,
      dayIndex: idx,
      isToday: toLocalDateKey(d) === todayKey,
      dateKey: toLocalDateKey(d),
    };
  });
}

export function getMonthCalendarGrid(year: number, monthIndex: number): {
  leadingBlanks: number;
  days: number[];
  monthLabel: string;
} {
  const first = new Date(year, monthIndex, 1);
  const leadingBlanks = first.getDay(); // 0 = Sun .. 6 = Sat
  const totalDays = new Date(year, monthIndex + 1, 0).getDate();
  const days = Array.from({ length: totalDays }, (_, i) => i + 1);
  const monthLabel = first.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  return { leadingBlanks, days, monthLabel };
}

export function computeDaysUntil(deadline: string | Date | undefined, nowMs: number): number | null {
  if (!deadline) return null;
  const parsed = deadline instanceof Date ? deadline : new Date(deadline);
  if (Number.isNaN(parsed.getTime())) return null;
  const now = new Date(nowMs);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startTarget = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()).getTime();
  return Math.round((startTarget - startToday) / 86_400_000);
}

export function formatRelativeDaysLabel(
  daysLeft: number | null | undefined,
  style: "long" | "short" = "long",
): string {
  if (typeof daysLeft !== "number" || !Number.isFinite(daysLeft)) {
    return style === "short" ? "Open" : "Open call";
  }
  if (daysLeft < 0) return "Closed";
  if (daysLeft === 0) return style === "short" ? "Today" : "Due today";
  if (daysLeft === 1) return style === "short" ? "1d left" : "1 day left";
  return style === "short" ? `${daysLeft}d left` : `${daysLeft} days left`;
}
