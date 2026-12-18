// Tests for lib/reminder-plan.ts. Run: node --experimental-strip-types scripts/test-reminder-plan.mts
import assert from "node:assert/strict";
import dayjs from "dayjs";
import { inQuietHours, planReminders } from "../lib/reminder-plan.ts";

const now = dayjs("2026-12-18T07:00:00"); // a Friday
const base = { userId: "u", timeOfDayISO: now.toISOString(), createdAt: "2026-12-01T00:00:00", notify: true };
const med = (o: Record<string, unknown>) => ({ ...base, dosage: "", frequency: "once", timeHHmm: "08:00", times: ["08:00"], ...o }) as never;
const opts = { now, showNames: true, quietHours: null, shiftMin: 0, budget: 58 };
let n = 0;
const test = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };

test("daily medication → one repeating time-sensitive reminder", () => {
  const p = planReminders([med({ id: "m1", name: "Metformin", dosage: "500 mg" })], opts);
  assert.equal(p.length, 1);
  assert.deepEqual(p[0].trigger, { type: "daily", hour: 8, minute: 0 });
  assert.equal(p[0].interruption, "timeSensitive");
  assert.equal(p[0].channel, "reminders");
  assert.equal(p[0].body, "Metformin · 500 mg");
});

test("four supplements at 8:00 → one combined reminder", () => {
  const ss = ["D3", "Fish oil", "Zinc", "B12"].map((name, i) => med({ id: `s${i}`, name, kind: "supplement" }));
  const p = planReminders(ss, opts);
  assert.equal(p.length, 1);
  assert.deepEqual(p[0].data.medIds, ["s0", "s1", "s2", "s3"]);
  assert.equal(p[0].body, "D3, Fish oil, Zinc +1 more");
  assert.equal(p[0].channel, "supplements");
});

test("private lock screen hides names", () => {
  const p = planReminders([med({ id: "s1", name: "D3", kind: "supplement" }), med({ id: "s2", name: "Zinc", kind: "supplement" })], { ...opts, showNames: false });
  assert.equal(p[0].body, "2 supplements due. A quick check-in for today's routine.");
});

test("as-needed and notify:false never remind", () => {
  const p = planReminders([med({ id: "a", name: "Ibuprofen", asNeeded: true, frequency: "prn" }), med({ id: "b", name: "X", notify: false })], opts);
  assert.equal(p.length, 0);
});

test("Monday-only weekly dose uses a weekly trigger on Monday (expo weekday 2)", () => {
  const p = planReminders([med({ id: "w", name: "Methotrexate", weekdays: [1], times: ["09:00"], timeHHmm: "09:00" })], opts);
  assert.deepEqual(p.map((x) => x.trigger), [{ type: "weekly", weekday: 2, hour: 9, minute: 0 }]);
});

test("course stops after its end date", () => {
  const p = planReminders([med({ id: "c", name: "Amoxicillin", frequency: "twice", times: ["08:00", "20:00"], endDate: "2026-12-20" })], opts);
  const dates = p.map((x) => (x.trigger as { date: Date }).date.toISOString());
  assert.equal(p.length, 6); // 18th, 19th, 20th × 2
  assert.ok(dates.every((d) => dayjs(d).isBefore(dayjs("2026-12-21"))));
});

test("follow-ups: one per dose for 7 days, 30 min later, skipped in quiet hours", () => {
  const m = med({ id: "f", name: "Lisinopril", followUp: true, times: ["08:00", "22:00"], frequency: "twice" });
  const all = planReminders([m], opts).filter((x) => x.followUpKey);
  assert.ok(all.length >= 14);
  assert.equal(dayjs((all[0].trigger as { date: Date }).date).format("HH:mm"), "08:30");
  assert.equal(all[0].followUpKey, "f|2026-12-18|08:00");
  const quiet = planReminders([m], { ...opts, quietHours: { start: "22:00", end: "07:00" } }).filter((x) => x.followUpKey);
  assert.ok(quiet.every((x) => dayjs((x.trigger as { date: Date }).date).format("HH:mm") === "08:30"));
});

test("quiet hours silence supplements but never medications", () => {
  const p = planReminders(
    [med({ id: "m", name: "Med", times: ["23:00"], timeHHmm: "23:00" }), med({ id: "s", name: "Mg", kind: "supplement", times: ["23:00"], timeHHmm: "23:00" })],
    { ...opts, quietHours: { start: "22:00", end: "07:00" } }
  );
  const medP = p.find((x) => x.data.kind === "medication")!;
  const suppP = p.find((x) => x.data.kind === "supplement")!;
  assert.equal(medP.sound, true);
  assert.equal(medP.interruption, "timeSensitive");
  assert.equal(suppP.sound, false);
  assert.equal(suppP.interruption, "passive");
});

test("quiet hours window wraps midnight", () => {
  const q = { start: "22:00", end: "07:00" };
  assert.ok(inQuietHours(23 * 60, q) && inQuietHours(60, q) && !inQuietHours(12 * 60, q) && !inQuietHours(7 * 60, q));
});

test("budget keeps medications before supplements", () => {
  const meds = Array.from({ length: 3 }, (_, i) => med({ id: `c${i}`, name: `Course${i}`, frequency: "thrice", times: ["08:00", "14:00", "20:00"], endDate: "2027-01-31", followUp: true }));
  const supps = Array.from({ length: 5 }, (_, i) => med({ id: `s${i}`, name: `S${i}`, kind: "supplement", times: [`0${i + 1}:15`], timeHHmm: `0${i + 1}:15` }));
  const p = planReminders([...meds, ...supps], { ...opts, budget: 40 });
  assert.equal(p.length, 40);
  assert.ok(p.filter((x) => x.priority === 1).length === 30); // 10 per course
  assert.equal(p.filter((x) => x.data.kind === "supplement").length, 0);
});

test("home time while travelling shifts reminders (and weekday across midnight)", () => {
  const p = planReminders([med({ id: "w", name: "Weekly", weekdays: [1], times: ["23:30"], timeHHmm: "23:30" })], { ...opts, shiftMin: 60 });
  assert.deepEqual(p[0].trigger, { type: "weekly", weekday: 3, hour: 0, minute: 30 });
  const d = planReminders([med({ id: "d", name: "Daily", times: ["08:00"] })], { ...opts, shiftMin: -300 });
  assert.deepEqual(d[0].trigger, { type: "daily", hour: 3, minute: 0 });
});

test("every-3-days anchors on creation day", () => {
  const p = planReminders([med({ id: "i", name: "Every3", frequency: "every:3", createdAt: "2026-12-17T10:00:00" })], opts);
  const days = p.map((x) => dayjs((x.trigger as { date: Date }).date).format("MM-DD"));
  assert.deepEqual(days.slice(0, 3), ["12-20", "12-23", "12-26"]);
});

console.log(`\n${n} passed`);
