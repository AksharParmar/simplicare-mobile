import dayjs from "dayjs";

const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export type BucketKey = "Morning" | "Afternoon" | "Evening" | "Night";

export function bucketForHHmm(hhmm: string): BucketKey {
  const h = Number((hhmm || "99:99").split(":")[0]);
  if (h >= 5 && h <= 11) return "Morning";
  if (h >= 12 && h <= 16) return "Afternoon";
  if (h >= 17 && h <= 20) return "Evening";
  return "Night";
}

export function bucketIcon(b: BucketKey) {
  if (b === "Morning") return "Sun" as const;
  if (b === "Afternoon") return "Sun" as const;
  if (b === "Evening") return "Moon" as const;
  return "Moon" as const;
}

export function formatHHmmTo12h(hhmm: string): string {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return "--:--";
  const [hStr, m] = hhmm.split(":");
  const h = Number(hStr);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
}

export function nextOccurrenceISO(hhmm: string): string | null {
  if (!HHMM_RE.test(hhmm.trim())) return null;
  const [H, M] = hhmm.split(":").map(Number);
  const t = dayjs().hour(H).minute(M).second(0).millisecond(0);
  return (t.isAfter(dayjs()) ? t : t.add(1, "day")).toISOString();
}

// Interval meds are stored as `every:N` in the frequency field (no extra DB
// column). Returns N (>= 2) for an interval frequency, else null.
export function intervalDaysOf(freq: string): number | null {
  const m = /^every:(\d+)$/.exec(freq);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) && n >= 2 ? n : null;
}

// Sensible default dose times per frequency — the user can edit each one.
export function defaultTimesForFreq(freq: string): string[] {
  switch (freq) {
    case "twice":
      return ["08:00", "20:00"];
    case "thrice":
      return ["08:00", "14:00", "20:00"];
    default:
      return ["08:00"]; // once / custom start with one
  }
}

const DAY_MIN = 24 * 60;

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function fromMinutes(min: number): string {
  const m = ((min % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

// Valid times, first occurrence wins, original order kept.
function uniqueTimes(times: string[]): string[] {
  return times.filter((t, i) => HHMM_RE.test(t) && times.indexOf(t) === i);
}

export function sortTimes(times: string[]): string[] {
  return [...times].sort((a, b) => toMinutes(a) - toMinutes(b));
}

// True when two doses share the same time (they'd collapse into one reminder).
export function hasDuplicateTimes(times: string[]): boolean {
  return new Set(times).size !== times.length;
}

// A sensible slot for one more dose: a few hours after the latest one, skipping
// the small hours and any time already taken. Falls back to finer steps (and
// night slots) only when the day is crowded.
export function nextFreeTime(times: string[]): string {
  const taken = new Set(uniqueTimes(times).map(toMinutes));
  if (taken.size === 0) return "08:00";
  const latest = Math.max(...taken);
  const passes: { step: number; skipNight: boolean }[] = [
    { step: 240, skipNight: true },
    { step: 60, skipNight: true },
    { step: 60, skipNight: false },
    { step: 15, skipNight: false },
  ];
  for (const { step, skipNight } of passes) {
    for (let k = 1; k * step < DAY_MIN; k++) {
      const cand = (latest + k * step) % DAY_MIN;
      const hour = Math.floor(cand / 60);
      if (skipNight && (hour >= 23 || hour < 6)) continue;
      if (!taken.has(cand)) return fromMinutes(cand);
    }
  }
  return "12:00";
}

const FIXED_COUNT: Record<string, number> = { once: 1, twice: 2, thrice: 3 };

// The untouched preset lists (what a fresh form or a preset switch produces).
function isPreset(times: string[]): boolean {
  return ["once", "twice", "thrice"].some(
    (f) => defaultTimesForFreq(f).join() === times.join()
  );
}

// Reshape an existing times list to match a newly-chosen frequency. Untouched
// presets switch to the new frequency's presets (Twice -> 3× gives 8 AM,
// 2 PM, 8 PM). Times the user picked themselves are kept where the counts
// overlap, and any extra doses get distinct, evenly spaced slots. The result
// never contains the same time twice.
export function resizeTimesForFreq(times: string[], freq: string): string[] {
  const fixed = FIXED_COUNT[freq] ?? null;
  const defaults = defaultTimesForFreq(freq);
  const current = uniqueTimes(times);
  if (!current.length) return defaults;
  if (fixed === null) return current; // custom / every N: keep the user's count
  if (isPreset(current)) return defaults;
  if (current.length >= fixed) return current.slice(0, fixed);

  // Growing a customised list: space the new doses from the first one
  // (12 h apart for twice, 6 h for 3×), then fall back to any free slot.
  const out = [...current];
  const gap = DAY_MIN / (fixed === 2 ? 2 : 4);
  const anchor = toMinutes(current[0]);
  for (let k = 1; out.length < fixed && k * gap < DAY_MIN; k++) {
    const cand = fromMinutes(anchor + k * gap);
    if (!out.includes(cand)) out.push(cand);
  }
  while (out.length < fixed) out.push(nextFreeTime(out));
  return sortTimes(out);
}

export function todayLabel(): string {
  return dayjs().format("dddd, MMM D");
}

export function greetingFor(name?: string | null): string {
  const h = dayjs().hour();
  const base = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const trimmed = name?.trim();
  return trimmed ? `${base}, ${trimmed}.` : `${base}.`;
}
