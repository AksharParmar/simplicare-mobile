// Numbers for the Streak & stats screen, worked out on the device from the
// store's items and adherence records. Medications and supplements are kept
// apart throughout, so a skipped supplement never lowers a medication number.
import dayjs, { type Dayjs } from "dayjs";
import {
  courseProgress,
  createdDayOf,
  type CourseProgress,
  type DayTally,
  earliestCreatedDay,
  expandDosesForDate,
  indexTaken,
  type Medication,
  outcomeOf,
  type TakenIndex,
  tallyDay,
} from "../../../../lib/api/medications";
import type { RawAdherence } from "../../../../lib/store/types";
import { formatHHmmTo12h } from "../../../utils/time";

export const WINDOW_DAYS = 30;
export const PRN_WINDOW_DAYS = 7;
// How far back streaks (and courses) look. Never before the first item existed.
export const LOOKBACK_DAYS = 365;

// "today" = doses still open today: not a miss yet, just not done.
export type StripState = "taken" | "missed" | "none" | "today";
export type StripDay = { date: Dayjs; state: StripState };

export type MedicationStats = {
  percent: number | null;
  taken: number;
  scheduled: number;
  currentStreak: number;
  bestStreak: number;
  strip: StripDay[];
};

export type SupplementStats = {
  // Days every scheduled supplement was taken.
  daysTaken: number;
  // Days with a supplement scheduled (today only once it's complete).
  daysScheduled: number;
  strip: StripDay[];
};

export type ItemStat = { med: Medication; percent: number | null; taken: number; scheduled: number };
export type CourseStat = { med: Medication; progress: CourseProgress; taken: number; scheduled: number };
export type AsNeededStat = { med: Medication; recentCount: number; last: { date: string; time?: string } | null };

export type Stats = {
  medications: MedicationStats | null;
  supplements: SupplementStats | null;
  items: ItemStat[];
  courses: CourseStat[];
  asNeeded: AsNeededStat[];
};

// First day the screen needs records for.
export function fetchStart(meds: Medication[], today: Dayjs = dayjs().startOf("day")): Dayjs {
  const lookback = today.subtract(LOOKBACK_DAYS, "day");
  const earliest = earliestCreatedDay(meds);
  const windowStart = today.subtract(WINDOW_DAYS - 1, "day");
  const from = earliest && earliest.isAfter(lookback) ? earliest : lookback;
  // Keep the whole 30-day window even for a brand-new user.
  return from.isAfter(windowStart) ? windowStart : from;
}

// Rounded, but never shows 100% unless every dose was taken.
export function percentOf(taken: number, scheduled: number): number | null {
  if (scheduled === 0) return null;
  if (taken >= scheduled) return 100;
  return Math.min(99, Math.round((taken / scheduled) * 100));
}

// Today's doses that are still ahead of the clock don't count yet, so the
// morning's percentage isn't dragged down by the evening dose.
function tallyDueSoFar(meds: Medication[], date: Dayjs, index: TakenIndex, nowHHmm: string): DayTally {
  const t = tallyDay(meds, date, index);
  if (!date.isSame(dayjs(), "day")) return t;
  const perMed = index.get(date.format("YYYY-MM-DD"));
  const pending = expandDosesForDate(meds, date).filter((d) => {
    if (d.timeHHmm <= nowHHmm) return false;
    const done = perMed?.get(d.med.id);
    return !(done?.has("*") || done?.has(d.timeHHmm));
  }).length;
  return { scheduled: t.scheduled - pending, taken: t.taken };
}

function sumTally(meds: Medication[], from: Dayjs, to: Dayjs, index: TakenIndex, nowHHmm: string): DayTally {
  let scheduled = 0;
  let taken = 0;
  for (let d = from; !d.isAfter(to, "day"); d = d.add(1, "day")) {
    const t = tallyDueSoFar(meds, d, index, nowHHmm);
    scheduled += t.scheduled;
    taken += t.taken;
  }
  return { scheduled, taken };
}

function dayState(meds: Medication[], date: Dayjs, index: TakenIndex, isToday: boolean): StripState {
  const outcome = outcomeOf(tallyDay(meds, date, index));
  return isToday && outcome === "missed" ? "today" : outcome;
}

function buildStrip(meds: Medication[], windowStart: Dayjs, today: Dayjs, index: TakenIndex): StripDay[] {
  const out: StripDay[] = [];
  for (let i = 0; i < WINDOW_DAYS; i++) {
    const date = windowStart.add(i, "day");
    out.push({ date, state: dayState(meds, date, index, i === WINDOW_DAYS - 1) });
  }
  return out;
}

// Same rule as Home: consecutive fully-taken days, days with nothing
// scheduled skipped, and today joining once it's complete.
function streaks(meds: Medication[], from: Dayjs, today: Dayjs, index: TakenIndex) {
  let run = 0;
  let best = 0;
  for (let d = from; d.isBefore(today, "day"); d = d.add(1, "day")) {
    const outcome = outcomeOf(tallyDay(meds, d, index));
    if (outcome === "missed") run = 0;
    else if (outcome === "taken") best = Math.max(best, ++run);
  }
  if (outcomeOf(tallyDay(meds, today, index)) === "taken") best = Math.max(best, ++run);
  return { current: run, best };
}

export function buildStats(meds: Medication[], records: RawAdherence[], now: Dayjs = dayjs()): Stats {
  const today = now.startOf("day");
  const nowHHmm = now.format("HH:mm");
  const windowStart = today.subtract(WINDOW_DAYS - 1, "day");
  const from = fetchStart(meds, today);
  const index = indexTaken(records);

  const scheduled = meds.filter((m) => !m.asNeeded);
  const medsOnly = scheduled.filter((m) => m.kind === "medication");
  const suppsOnly = scheduled.filter((m) => m.kind === "supplement");

  let medications: MedicationStats | null = null;
  if (medsOnly.length) {
    const t = sumTally(medsOnly, windowStart, today, index, nowHHmm);
    const s = streaks(medsOnly, from, today, index);
    medications = {
      percent: percentOf(t.taken, t.scheduled),
      taken: t.taken,
      scheduled: t.scheduled,
      currentStreak: s.current,
      bestStreak: s.best,
      strip: buildStrip(medsOnly, windowStart, today, index),
    };
  }

  let supplements: SupplementStats | null = null;
  if (suppsOnly.length) {
    const strip = buildStrip(suppsOnly, windowStart, today, index);
    supplements = {
      daysTaken: strip.filter((d) => d.state === "taken").length,
      daysScheduled: strip.filter((d) => d.state === "taken" || d.state === "missed").length,
      strip,
    };
  }

  // Items with something due in the window, plus ones added during it whose
  // first dose hasn't come round yet.
  const items = scheduled
    .map((med): ItemStat => {
      const t = sumTally([med], windowStart, today, index, nowHHmm);
      return { med, percent: percentOf(t.taken, t.scheduled), taken: t.taken, scheduled: t.scheduled };
    })
    .filter((s) => s.scheduled > 0 || !(createdDayOf(s.med)?.isBefore(windowStart) ?? false))
    .sort(byKindThenName);

  // Running courses, plus ones that finished within the window.
  const courses = scheduled
    .flatMap((med): CourseStat[] => {
      const progress = courseProgress(med, today);
      if (!progress || !med.endDate) return [];
      const end = dayjs(med.endDate).startOf("day");
      if (end.isBefore(windowStart, "day")) return [];
      const created = createdDayOf(med);
      const start = created && created.isAfter(from) ? created : from;
      const t = sumTally([med], start, end.isBefore(today) ? end : today, index, nowHHmm);
      return [{ med, progress, taken: t.taken, scheduled: t.scheduled }];
    })
    .sort((a, b) => Number(a.progress.done) - Number(b.progress.done) || byKindThenName(a, b));

  const recentFrom = today.subtract(PRN_WINDOW_DAYS - 1, "day").format("YYYY-MM-DD");
  const asNeeded = meds
    .filter((m) => m.asNeeded)
    .map((med): AsNeededStat => {
      const logs = records.filter((r) => r.taken && r.medId === med.id);
      let last: AsNeededStat["last"] = null;
      for (const r of logs) {
        const key = `${r.date} ${r.time ?? ""}`;
        if (!last || key > `${last.date} ${last.time ?? ""}`) last = { date: r.date, time: r.time };
      }
      return { med, recentCount: logs.filter((r) => r.date >= recentFrom).length, last };
    })
    .sort(byKindThenName);

  return { medications, supplements, items, courses, asNeeded };
}

// "1 day" / "3 days".
export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

// "today at 8:30 AM" / "yesterday at 8:30 AM" / "on Mon, Dec 8 at 8:30 AM".
export function lastLoggedPhrase(date: string, time?: string, today: Dayjs = dayjs()): string {
  const d = dayjs(date);
  const day = d.isSame(today, "day")
    ? "today"
    : d.isSame(today.subtract(1, "day"), "day")
      ? "yesterday"
      : `on ${d.format(d.isSame(today, "year") ? "ddd, MMM D" : "MMM D, YYYY")}`;
  return time ? `${day} at ${formatHHmmTo12h(time)}` : day;
}

function byKindThenName(a: { med: Medication }, b: { med: Medication }): number {
  if (a.med.kind !== b.med.kind) return a.med.kind === "medication" ? -1 : 1;
  return a.med.name.localeCompare(b.med.name);
}
