import dayjs, { type Dayjs } from "dayjs";
import type { ItemKind, RawAdherence, RawMed } from "../store/types";
import { bucketForHHmm, type BucketKey, formatHHmmTo12h, intervalDaysOf } from "../../src/utils/time";

// UI-facing shape used by screens.
export type Medication = {
  id: string;
  name: string;
  dose: string;
  dosage: string;
  freq: string;
  time: string;
  timeHHmm: string;
  // Every dose time for the day (HH:mm, ascending). At least one entry.
  times: string[];
  // Set for interval meds ("every N days"); undefined means daily.
  intervalDays?: number;
  group: BucketKey;
  taken: boolean;
  note?: string;
  notify: boolean;
  kind: ItemKind;
  asNeeded: boolean;
  endDate?: string;
  // Set only when limited to some days of the week (0 = Sunday).
  weekdays?: number[];
  followUp: boolean;
  createdAt: string;
};

export function toMedication(raw: RawMed, taken: boolean): Medication {
  const hhmm =
    raw.timeHHmm ||
    (raw.timeOfDayISO ? dayjs(raw.timeOfDayISO).format("HH:mm") : "99:99");
  const times = raw.times?.length ? [...raw.times].sort((a, b) => a.localeCompare(b)) : [hhmm];
  return {
    id: raw.id,
    name: raw.name,
    dose: raw.dosage,
    dosage: raw.dosage,
    freq:
      raw.weekdays?.length && raw.weekdays.length < 7
        ? `${prettyFrequency(raw.frequency).replace(" daily", "")} · ${weekdayLabel(raw.weekdays)}`
        : prettyFrequency(raw.frequency),
    time: formatHHmmTo12h(times[0]),
    timeHHmm: times[0],
    times,
    intervalDays: intervalDaysOf(raw.frequency) ?? undefined,
    group: bucketForHHmm(times[0]),
    taken,
    note: raw.note,
    notify: raw.notify ?? true,
    kind: raw.kind ?? "medication",
    asNeeded: raw.asNeeded ?? raw.frequency === "prn",
    endDate: raw.endDate || undefined,
    weekdays: raw.weekdays?.length && raw.weekdays.length < 7 ? [...raw.weekdays].sort() : undefined,
    followUp: raw.followUp ?? false,
    createdAt: raw.createdAt,
  };
}

// A single dose occurrence — one med can yield several (one per time). Used by
// Home and the calendar to show/track each dose independently.
export type Dose = {
  key: string; // `${medId}@${timeHHmm}` — also the per-dose adherence identity
  med: Medication;
  timeHHmm: string;
  timeLabel: string;
  group: BucketKey;
};

export function doseKey(medId: string, timeHHmm: string): string {
  return `${medId}@${timeHHmm}`;
}

// Expand meds into individual doses, sorted by time of day.
export function expandDoses(meds: Medication[]): Dose[] {
  const doses: Dose[] = [];
  for (const med of meds) {
    for (const t of med.times) {
      doses.push({
        key: doseKey(med.id, t),
        med,
        timeHHmm: t,
        timeLabel: formatHHmmTo12h(t),
        group: bucketForHHmm(t),
      });
    }
  }
  return doses.sort((a, b) => a.timeHHmm.localeCompare(b.timeHHmm));
}

// Doses that fall on a specific date — drops interval meds not active that day.
export function expandDosesForDate(meds: Medication[], date: Dayjs): Dose[] {
  return expandDoses(meds.filter((m) => isActiveOn(m, date)));
}

export function prettyFrequency(freq: string): string {
  switch (freq) {
    case "once":
      return "Once daily";
    case "twice":
      return "Twice daily";
    case "thrice":
      return "3× daily";
    case "prn":
      return "As needed";
    case "every:7":
      return "Weekly";
    default: {
      const n = intervalDaysOf(freq);
      if (n) return `Every ${n} days`;
      return freq || "As needed";
    }
  }
}

// Start of the (local) day a med was created, or null when the record has no
// usable timestamp — callers then treat it as having no lower bound.
export function createdDayOf(med: Medication): Dayjs | null {
  if (!med.createdAt) return null;
  const d = dayjs(med.createdAt);
  return d.isValid() ? d.startOf("day") : null;
}

// Earliest creation day across meds (null if none has one).
export function earliestCreatedDay(meds: Medication[]): Dayjs | null {
  let out: Dayjs | null = null;
  for (const m of meds) {
    const d = createdDayOf(m);
    if (d && (!out || d.isBefore(out))) out = d;
  }
  return out;
}

// Whether a med has doses on a given date. Nothing is scheduled before the
// day it was created; after that daily meds are always active and interval
// meds fall every N days, anchored (day 0) on the creation date.
export function isActiveOn(med: Medication, date: Dayjs): boolean {
  // As-needed items are logged, never scheduled.
  if (med.asNeeded) return false;
  const created = createdDayOf(med);
  const day = date.startOf("day");
  if (created && day.isBefore(created)) return false;
  if (med.endDate && day.isAfter(dayjs(med.endDate), "day")) return false;
  if (med.weekdays && !med.weekdays.includes(day.day())) return false;
  if (!med.intervalDays) return true;
  const anchor = created ?? dayjs().startOf("day");
  const diff = day.diff(anchor, "day");
  return diff >= 0 && diff % med.intervalDays === 0;
}

// ── Day roll-ups (Home's week strip, the adherence calendar, med detail) ──

// Taken records grouped by date, then by med: the set of dose times taken.
// A legacy whole-day record (no time) is stored as "*" and covers every dose.
export type TakenIndex = Map<string, Map<string, Set<string>>>;

export function indexTaken(records: RawAdherence[]): TakenIndex {
  const index: TakenIndex = new Map();
  for (const r of records) {
    if (!r.taken) continue;
    const perMed = index.get(r.date) ?? new Map<string, Set<string>>();
    index.set(r.date, perMed);
    const times = perMed.get(r.medId) ?? new Set<string>();
    perMed.set(r.medId, times);
    times.add(r.time ?? "*");
  }
  return index;
}

export type DayTally = { scheduled: number; taken: number };

// How many doses were scheduled on a date (respecting creation dates and
// intervals) and how many of those were taken. Today matches doses by exact
// time, like Home's checkboxes. Past days count a med's taken records up to
// its scheduled count instead, so editing a dose time later doesn't turn
// history into "missed" — past doses can't be re-checked at the new time.
export function tallyDay(meds: Medication[], date: Dayjs, index: TakenIndex): DayTally {
  const doses = expandDosesForDate(meds, date);
  const perMed = index.get(date.format("YYYY-MM-DD"));
  if (!perMed) return { scheduled: doses.length, taken: 0 };
  const exact = date.isSame(dayjs(), "day");
  const scheduledByMed = new Map<string, string[]>();
  for (const d of doses) {
    const list = scheduledByMed.get(d.med.id) ?? [];
    list.push(d.timeHHmm);
    scheduledByMed.set(d.med.id, list);
  }
  let taken = 0;
  for (const [medId, times] of scheduledByMed) {
    const done = perMed.get(medId);
    if (!done) continue;
    if (done.has("*")) taken += times.length;
    else if (exact) taken += times.filter((t) => done.has(t)).length;
    else taken += Math.min(times.length, done.size);
  }
  return { scheduled: doses.length, taken };
}

// A day is "taken" once every scheduled dose is taken, "missed" if some were
// scheduled and not all taken, and "none" if nothing was scheduled (before
// the med existed, or an interval med's off day). Callers decide how to show
// today while doses are still pending, and future days.
export type DayOutcome = "taken" | "missed" | "none";

export function outcomeOf(t: DayTally): DayOutcome {
  if (t.scheduled === 0) return "none";
  return t.taken >= t.scheduled ? "taken" : "missed";
}

export function sortByTime(meds: Medication[]): Medication[] {
  return [...meds].sort((a, b) => a.timeHHmm.localeCompare(b.timeHHmm));
}

// ── Courses (an item with an end date) ──

export type CourseProgress = { day: number; total: number; daysLeft: number; done: boolean };

// "Day 3 of 7" for a course, counted from the day it was added. Null for
// open-ended items.
export function courseProgress(med: Medication, on: Dayjs = dayjs()): CourseProgress | null {
  if (!med.endDate) return null;
  const start = createdDayOf(med) ?? on.startOf("day");
  const end = dayjs(med.endDate).startOf("day");
  const total = end.diff(start, "day") + 1;
  const day = on.startOf("day").diff(start, "day") + 1;
  return { day: Math.min(Math.max(day, 1), total), total, daysLeft: Math.max(end.diff(on.startOf("day"), "day"), 0), done: on.startOf("day").isAfter(end) };
}

// End date for a course of `days` days starting today (inclusive).
export function endDateForDays(days: number, from: Dayjs = dayjs()): string {
  return from.startOf("day").add(days - 1, "day").format("YYYY-MM-DD");
}

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// "Mon, Wed, Fri" / "Weekdays" / "Weekends".
export function weekdayLabel(days: number[]): string {
  const set = [...new Set(days)].sort();
  const key = set.join(",");
  if (key === "1,2,3,4,5") return "Weekdays";
  if (key === "0,6") return "Weekends";
  if (set.length === 1) return `${WEEKDAY_SHORT[set[0]]}s`;
  return set.map((d) => WEEKDAY_SHORT[d]).join(", ");
}
