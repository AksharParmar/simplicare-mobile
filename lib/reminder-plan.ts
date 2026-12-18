// Plans every dose reminder at once, so they can be combined and kept inside
// iOS's limit of 64 pending notifications per app. Pure: no Expo imports, so
// it can be tested on its own (scripts/test-reminder-plan.ts).
//
// Priority, highest first, when the budget runs short:
//   0 repeating medication reminders (1 slot per dose time, forever)
//   1 one-shot medication reminders (courses, every-N-days), soonest first
//   2 "still due" follow-ups, soonest first
//   3 repeating supplement reminders, combined per time slot
//   4 one-shot supplement reminders, combined per moment
// Supplements are combined: four supplements at 8:00 send one notification.
import dayjs, { type Dayjs } from "dayjs";
import type { RawMed } from "./store/types";

export type Channel = "reminders" | "supplements";

// Payload a reminder carries so its buttons know which dose(s) to act on.
// `date` is only set on snoozed copies (a snooze can cross midnight).
export type DoseNotificationData = {
  medIds: string[];
  time?: string;
  date?: string;
  kind: "medication" | "supplement";
};

export type PlannedTrigger =
  | { type: "daily"; hour: number; minute: number }
  | { type: "weekly"; weekday: number; hour: number; minute: number } // weekday 1 = Sunday
  | { type: "date"; date: Date };

export type Planned = {
  priority: number;
  sortAt: number;
  channel: Channel;
  title: string;
  body: string;
  sound: boolean;
  interruption: "timeSensitive" | "active" | "passive";
  data: DoseNotificationData;
  trigger: PlannedTrigger;
  // Set on follow-ups: `${medId}|${YYYY-MM-DD}|${HH:mm}` of the dose it chases.
  followUpKey?: string;
};

export type QuietHours = { start: string; end: string };

export type PlanOptions = {
  now: Dayjs;
  showNames: boolean;
  quietHours: QuietHours | null;
  // Minutes to add to every dose time ("keep home time" while travelling).
  shiftMin: number;
  budget: number;
};

export const FOLLOW_UP_MIN = 30;
const FOLLOW_UP_DAYS = 7;
const MED_ONESHOT_DAYS = 30;
const MED_ONESHOT_MAX = 10;
const SUPP_ONESHOT_DAYS = 14;

export const followUpKey = (medId: string, date: string, time: string) => `${medId}|${date}|${time}`;

function parseHHmm(hhmm: string): number | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function intervalOf(freq: string): number | null {
  const m = /^every:(\d+)$/.exec(freq);
  const n = m ? parseInt(m[1], 10) : NaN;
  return Number.isFinite(n) && n >= 2 ? n : null;
}

const pad = (n: number) => String(n).padStart(2, "0");
const fmt = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
const mod = (n: number, m: number) => ((n % m) + m) % m;

export function inQuietHours(minuteOfDay: number, q: QuietHours | null): boolean {
  if (!q) return false;
  const s = parseHHmm(q.start);
  const e = parseHHmm(q.end);
  if (s === null || e === null || s === e) return false;
  return s < e ? minuteOfDay >= s && minuteOfDay < e : minuteOfDay >= s || minuteOfDay < e;
}

type Item = {
  med: RawMed;
  times: number[]; // minutes of day, as entered
  interval: number | null;
  weekdays: number[] | null; // 0 = Sunday
  end: Dayjs | null;
  supplement: boolean;
};

function toItem(med: RawMed): Item | null {
  // As-needed items never remind: the app shouldn't suggest when to take them.
  if (med.notify === false || med.asNeeded || med.frequency === "prn") return null;
  const raw = med.times?.length ? med.times : [med.timeHHmm];
  const times = [...new Set(raw.map(parseHHmm).filter((t): t is number => t !== null))].sort((a, b) => a - b);
  if (!times.length) return null;
  const weekdays = med.weekdays?.length && med.weekdays.length < 7 ? [...med.weekdays].sort() : null;
  return {
    med,
    times,
    interval: intervalOf(med.frequency),
    weekdays,
    end: med.endDate ? dayjs(med.endDate).endOf("day") : null,
    supplement: med.kind === "supplement",
  };
}

// Doses on fixed days repeat forever, so one repeating trigger covers them.
const repeats = (it: Item) => !it.interval && !it.end;

// Upcoming dose moments within `days`, as entered (day + time), then shifted.
function occurrences(it: Item, o: PlanOptions, days: number) {
  const anchor = dayjs(it.med.createdAt).startOf("day");
  const out: { at: Dayjs; ymd: string; time: string }[] = [];
  for (let i = -1; i <= days; i++) {
    const day = o.now.startOf("day").add(i, "day");
    if (day.isBefore(anchor, "day")) continue;
    if (it.end && day.isAfter(it.end, "day")) continue;
    if (it.weekdays && !it.weekdays.includes(day.day())) continue;
    if (it.interval && day.diff(anchor, "day") % it.interval !== 0) continue;
    for (const t of it.times) {
      const at = day.add(t + o.shiftMin, "minute");
      if (at.isAfter(o.now)) out.push({ at, ymd: day.format("YYYY-MM-DD"), time: fmt(t) });
    }
  }
  return out.sort((a, b) => a.at.valueOf() - b.at.valueOf());
}

// Daily / weekly triggers for one entered time, shifted for home-time travel.
function repeatingTriggers(t: number, weekdays: number[] | null, shiftMin: number): PlannedTrigger[] {
  const shifted = t + shiftMin;
  const local = mod(shifted, 1440);
  const dayDelta = Math.floor(shifted / 1440);
  const hour = Math.floor(local / 60);
  const minute = local % 60;
  if (!weekdays) return [{ type: "daily", hour, minute }];
  return weekdays.map((d) => ({ type: "weekly", weekday: mod(d + dayDelta, 7) + 1, hour, minute }));
}

function medBody(med: RawMed, showNames: boolean) {
  if (!showNames) return "Open SimpliCare to see which dose is due.";
  return med.dosage ? `${med.name} · ${med.dosage}` : med.name;
}

function suppBody(meds: RawMed[], showNames: boolean) {
  if (!showNames) {
    return meds.length === 1
      ? "A quick check-in for today's routine."
      : `${meds.length} supplements due. A quick check-in for today's routine.`;
  }
  if (meds.length === 1) return medBody(meds[0], true);
  const names = meds.map((m) => m.name);
  return names.length <= 3 ? names.join(", ") : `${names.slice(0, 3).join(", ")} +${names.length - 3} more`;
}

export function planReminders(meds: RawMed[], o: PlanOptions): Planned[] {
  const items = meds.map(toItem).filter((x): x is Item => !!x);
  const out: Planned[] = [];

  // ── Medications: one reminder per dose, never quieted ──
  for (const it of items.filter((x) => !x.supplement)) {
    const base = {
      channel: "reminders" as const,
      title: "Time for your medication",
      body: medBody(it.med, o.showNames),
      sound: true,
      interruption: "timeSensitive" as const,
    };
    if (repeats(it)) {
      for (const t of it.times) {
        for (const trigger of repeatingTriggers(t, it.weekdays, o.shiftMin)) {
          out.push({ ...base, priority: 0, sortAt: 0, trigger, data: { medIds: [it.med.id], time: fmt(t), kind: "medication" } });
        }
      }
    } else {
      for (const occ of occurrences(it, o, MED_ONESHOT_DAYS).slice(0, MED_ONESHOT_MAX)) {
        out.push({
          ...base,
          priority: 1,
          sortAt: occ.at.valueOf(),
          trigger: { type: "date", date: occ.at.toDate() },
          data: { medIds: [it.med.id], time: occ.time, kind: "medication" },
        });
      }
    }
    // One "still due" nudge per dose, skipped inside quiet hours.
    if (it.med.followUp) {
      for (const occ of occurrences(it, o, FOLLOW_UP_DAYS)) {
        const at = occ.at.add(FOLLOW_UP_MIN, "minute");
        if (inQuietHours(at.hour() * 60 + at.minute(), o.quietHours)) continue;
        out.push({
          ...base,
          priority: 2,
          sortAt: at.valueOf(),
          title: "Still due",
          body: o.showNames ? `${it.med.name} isn't checked off yet.` : "A dose isn't checked off yet.",
          trigger: { type: "date", date: at.toDate() },
          data: { medIds: [it.med.id], time: occ.time, kind: "medication" },
          followUpKey: followUpKey(it.med.id, occ.ymd, occ.time),
        });
      }
    }
  }

  // ── Supplements: combined per slot, silent inside quiet hours ──
  const supps = items.filter((x) => x.supplement);
  const suppBase = (group: RawMed[], minuteOfDay: number) => {
    const quiet = inQuietHours(minuteOfDay, o.quietHours);
    return {
      channel: "supplements" as const,
      title: "Time for your supplements",
      body: suppBody(group, o.showNames),
      sound: !quiet,
      interruption: quiet ? ("passive" as const) : ("active" as const),
    };
  };

  // Repeating supplements: same days + same time → one notification.
  const slots = new Map<string, { t: number; weekdays: number[] | null; meds: RawMed[] }>();
  for (const it of supps.filter(repeats)) {
    for (const t of it.times) {
      const key = `${it.weekdays?.join(",") ?? "daily"}@${t}`;
      const slot = slots.get(key) ?? { t, weekdays: it.weekdays, meds: [] };
      slot.meds.push(it.med);
      slots.set(key, slot);
    }
  }
  for (const slot of slots.values()) {
    const local = mod(slot.t + o.shiftMin, 1440);
    for (const trigger of repeatingTriggers(slot.t, slot.weekdays, o.shiftMin)) {
      out.push({
        ...suppBase(slot.meds, local),
        priority: 3,
        sortAt: 0,
        trigger,
        data: { medIds: slot.meds.map((m) => m.id), time: fmt(slot.t), kind: "supplement" },
      });
    }
  }

  // One-shot supplements (courses, every-N-days): same moment → one notification.
  const moments = new Map<number, { at: Dayjs; time: string; meds: RawMed[] }>();
  for (const it of supps.filter((x) => !repeats(x))) {
    for (const occ of occurrences(it, o, SUPP_ONESHOT_DAYS)) {
      const m = moments.get(occ.at.valueOf()) ?? { at: occ.at, time: occ.time, meds: [] };
      m.meds.push(it.med);
      moments.set(occ.at.valueOf(), m);
    }
  }
  for (const m of moments.values()) {
    out.push({
      ...suppBase(m.meds, m.at.hour() * 60 + m.at.minute()),
      priority: 4,
      sortAt: m.at.valueOf(),
      trigger: { type: "date", date: m.at.toDate() },
      data: { medIds: m.meds.map((x) => x.id), time: m.time, kind: "supplement" },
    });
  }

  return out.sort((a, b) => a.priority - b.priority || a.sortAt - b.sortAt).slice(0, o.budget);
}
