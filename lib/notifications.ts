import dayjs from "dayjs";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { storage } from "../src/utils/storage";
import { type DoseNotificationData, followUpKey, type Planned, planReminders, type QuietHours } from "./reminder-plan";
import type { RawMed } from "./store/types";

export type { DoseNotificationData, QuietHours } from "./reminder-plan";

const NOTIF_MAP_KEY = "notif-ids";
const PREF_KEY = "prefs.notifications";
const SHOW_NAMES_KEY = "prefs.notifications.show-names";
const BETA_NOTICE_ID_KEY = "beta-notice-id";
const BETA_NOTICE_CHANNEL = "updates";
// Android channels: medications ring at high importance; supplements are quieter
// and can be muted on their own without touching medication reminders.
const MED_CHANNEL = "reminders";
const SUPP_CHANNEL = "supplements";
// Notification category carrying the "Mark taken" / "Snooze" buttons.
export const DOSE_CATEGORY = "dose";
export const ACTION_TAKEN = "taken";
export const ACTION_SNOOZE = "snooze";
const SNOOZE_MIN = 10;
// iOS keeps at most 64 pending notifications per app. Leave room for the
// weekly beta notice and a few snoozes.
const REMINDER_BUDGET = 58;

// medId -> list of scheduled notification ids (one per dose time).
type NotifMap = Record<string, string[]>;

// Follow-up ("still due") reminders, one-shot per dose: `${medId}|${YYYY-MM-DD}|${HH:mm}` -> id.
// Kept separately so checking a dose off can cancel just that day's follow-up.
const FOLLOW_UP_KEY = "notif-followups";
type FollowUpMap = Record<string, string>;

const QUIET_KEY = "prefs.quiet-hours";
const HOME_TZ_KEY = "prefs.home-tz";
const TZ_MODE_KEY = "prefs.tz-mode";

// Tolerate the previous shape (medId -> single id string) when reading.
function idsFor(entry: string[] | string | undefined): string[] {
  if (Array.isArray(entry)) return entry;
  return entry ? [entry] : [];
}

export function configureNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function getPermissionStatus(): Promise<Notifications.PermissionStatus> {
  const { status } = await Notifications.getPermissionsAsync();
  return status;
}

export async function requestPermissions(): Promise<boolean> {
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === "granted") return true;
  const { status } = await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowSound: true,
      allowBadge: false,
    },
  });
  return status === "granted";
}

export async function isRemindersEnabled(): Promise<boolean> {
  return storage.get<boolean>(PREF_KEY, true);
}

export async function setRemindersEnabled(enabled: boolean): Promise<void> {
  await storage.set<boolean>(PREF_KEY, enabled);
}

// Reminders show on the lock screen, so by default they don't say which
// medication is due. Users can opt in to names (Reminders settings).
export async function isShowMedNamesEnabled(): Promise<boolean> {
  return storage.get<boolean>(SHOW_NAMES_KEY, false);
}

export async function setShowMedNames(show: boolean): Promise<void> {
  await storage.set<boolean>(SHOW_NAMES_KEY, show);
}

// Quiet hours: supplement reminders arrive silently and follow-ups are skipped.
// Medication reminders always ring.
export type QuietHoursPref = QuietHours & { enabled: boolean };

export async function getQuietHours(): Promise<QuietHoursPref> {
  return storage.get<QuietHoursPref>(QUIET_KEY, { enabled: false, start: "22:00", end: "07:00" });
}

export async function setQuietHours(next: QuietHoursPref): Promise<void> {
  await storage.set<QuietHoursPref>(QUIET_KEY, next);
}

// ── Time zones ──
// Daily reminders follow the phone's local time. While travelling, the user
// can keep them on home time instead; the planner then shifts every dose by
// the difference between the two zones.
export type HomeZone = { tz: string; offsetMin: number };
export type TzMode = { mode: "local" | "home"; decidedFor?: string };

export const currentZone = (): HomeZone => ({
  tz: Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC",
  offsetMin: -new Date().getTimezoneOffset(),
});

export async function getHomeZone(): Promise<HomeZone | null> {
  return storage.get<HomeZone | null>(HOME_TZ_KEY, null);
}

export async function setHomeZone(zone: HomeZone): Promise<void> {
  await storage.set<HomeZone>(HOME_TZ_KEY, zone);
}

export async function getTzMode(): Promise<TzMode> {
  return storage.get<TzMode>(TZ_MODE_KEY, { mode: "local" });
}

export async function setTzMode(mode: TzMode): Promise<void> {
  await storage.set<TzMode>(TZ_MODE_KEY, mode);
}

async function homeShiftMin(): Promise<number> {
  const [mode, home] = await Promise.all([getTzMode(), getHomeZone()]);
  if (mode.mode !== "home" || !home) return 0;
  return currentZone().offsetMin - home.offsetMin;
}

function parseHHmm(hhmm: string): { hour: number; minute: number } | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number);
  return { hour: h, minute: m };
}

async function readMap(): Promise<NotifMap> {
  return storage.get<NotifMap>(NOTIF_MAP_KEY, {});
}

async function writeMap(next: NotifMap): Promise<void> {
  await storage.set(NOTIF_MAP_KEY, next);
}

async function readFollowUps(): Promise<FollowUpMap> {
  return storage.get<FollowUpMap>(FOLLOW_UP_KEY, {});
}

async function writeFollowUps(next: FollowUpMap): Promise<void> {
  await storage.set(FOLLOW_UP_KEY, next);
}

// "Snooze" on a reminder: the same reminder again in a few minutes, pinned to
// the original dose's date so a late-night snooze still records the right day.
export async function snoozeReminder(notification: Notifications.Notification): Promise<void> {
  const { content } = notification.request;
  const data = content.data as DoseNotificationData | undefined;
  if (!data?.medIds?.length) return;
  const at = dayjs(notification.date);
  await Notifications.scheduleNotificationAsync({
    content: {
      title: content.title ?? undefined,
      body: content.body ?? undefined,
      sound: "default",
      categoryIdentifier: DOSE_CATEGORY,
      interruptionLevel: data.kind === "supplement" ? "active" : "timeSensitive",
      data: { ...data, date: data.date ?? at.format("YYYY-MM-DD") } satisfies DoseNotificationData,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: dayjs().add(SNOOZE_MIN, "minute").toDate(),
      channelId: data.kind === "supplement" ? SUPP_CHANNEL : MED_CHANNEL,
    },
  });
}

// The "Mark taken" / "Snooze" buttons on every dose reminder. Taken runs in
// the background; nothing about the dose is shown on the button itself.
export async function registerNotificationCategories(): Promise<void> {
  try {
    await Notifications.setNotificationCategoryAsync(DOSE_CATEGORY, [
      { identifier: ACTION_TAKEN, buttonTitle: "Mark taken", options: { opensAppToForeground: false } },
      {
        identifier: ACTION_SNOOZE,
        buttonTitle: `Snooze ${SNOOZE_MIN} min`,
        options: { opensAppToForeground: false },
      },
    ]);
  } catch (err) {
    if (__DEV__) console.warn("[notifications] categories failed", err);
  }
}

// Checking a dose off cancels its "still due" nudge.
export async function cancelFollowUp(medId: string, date: string, time: string): Promise<void> {
  const map = await readFollowUps();
  const key = followUpKey(medId, date, time);
  if (!map[key]) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(map[key]);
  } catch {
    /* ignore */
  }
  const { [key]: _drop, ...rest } = map;
  await writeFollowUps(rest);
}

export async function cancelAllReminders(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    /* ignore */
  }
  await writeMap({});
  await writeFollowUps({});
  // The global cancel above also wipes the weekly beta notice — restore it so
  // it survives medication reschedules and the reminders on/off toggle.
  await scheduleBetaNotice();
}

// ---- Beta preview notice ----
// A weekly heads-up that the app is in beta and that AI chat / label scanning
// carry per-account limits, while everything else works normally. Independent
// of medication reminders (has its own id + channel) and idempotent, so app
// launches never stack duplicates. No-op without notification permission.
// Remove the call sites (or call cancelBetaNotice) when the beta ends.
export async function scheduleBetaNotice(): Promise<void> {
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") return;

  const priorId = await storage.get<string | null>(BETA_NOTICE_ID_KEY, null);
  if (priorId) {
    try {
      await Notifications.cancelScheduledNotificationAsync(priorId);
    } catch {
      /* ignore */
    }
  }

  try {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: "SimpliCare is in beta",
        body:
          "Your reminders and tracking work as normal. During the beta, AI chat and " +
          "label scanning have per-account limits. Thanks for helping us test!",
        data: { kind: "beta-notice" },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: 2, // Monday (1 = Sunday)
        hour: 10,
        minute: 0,
        channelId: BETA_NOTICE_CHANNEL,
      },
    });
    await storage.set<string>(BETA_NOTICE_ID_KEY, id);
  } catch (err) {
    if (__DEV__) console.warn("[notifications] beta notice schedule failed", err);
  }
}

export async function cancelBetaNotice(): Promise<void> {
  const priorId = await storage.get<string | null>(BETA_NOTICE_ID_KEY, null);
  if (priorId) {
    try {
      await Notifications.cancelScheduledNotificationAsync(priorId);
    } catch {
      /* ignore */
    }
  }
  await storage.set<string | null>(BETA_NOTICE_ID_KEY, null);
}

function toTrigger(p: Planned): Notifications.SchedulableNotificationTriggerInput {
  const channelId = p.channel;
  switch (p.trigger.type) {
    case "daily":
      return { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: p.trigger.hour, minute: p.trigger.minute, channelId };
    case "weekly":
      return {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: p.trigger.weekday,
        hour: p.trigger.hour,
        minute: p.trigger.minute,
        channelId,
      };
    default:
      return { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.trigger.date, channelId };
  }
}

// Replans every reminder from the full list: call after any add, edit or
// delete, on launch and on foreground. Planning everything together lets
// supplements share one notification per time slot and keeps the total
// under iOS's limit, highest priority first (see reminder-plan.ts).
// Returns how many items ended up with at least one reminder.
export async function rescheduleAllReminders(meds: RawMed[]): Promise<number> {
  await cancelAllReminders();
  const enabled = await isRemindersEnabled();
  if (!enabled) return 0;
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") return 0;

  const [showNames, quiet, shiftMin] = await Promise.all([isShowMedNamesEnabled(), getQuietHours(), homeShiftMin()]);
  const plan = planReminders(meds, {
    now: dayjs(),
    showNames,
    quietHours: quiet.enabled ? quiet : null,
    shiftMin,
    budget: REMINDER_BUDGET,
  });

  const map: NotifMap = {};
  const followUps: FollowUpMap = {};
  for (const p of plan) {
    try {
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: p.title,
          body: p.body,
          sound: p.sound ? "default" : undefined,
          categoryIdentifier: DOSE_CATEGORY,
          // Medication reminders break through Focus modes (needs the
          // time-sensitive entitlement in app.json).
          interruptionLevel: p.interruption,
          data: p.data,
        },
        trigger: toTrigger(p),
      });
      if (p.followUpKey) followUps[p.followUpKey] = id;
      else for (const medId of p.data.medIds) map[medId] = [...(map[medId] ?? []), id];
    } catch (err) {
      if (__DEV__) console.warn("[notifications] schedule failed", err);
    }
  }
  await writeMap(map);
  await writeFollowUps(followUps);
  return Object.keys(map).length;
}

export async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(MED_CHANNEL, {
    name: "Medication reminders",
    importance: Notifications.AndroidImportance.HIGH,
    sound: "default",
    vibrationPattern: [0, 250, 250, 250],
    // Respect the system "hide sensitive content on lock screen" setting.
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
  });
  await Notifications.setNotificationChannelAsync(SUPP_CHANNEL, {
    name: "Supplement reminders",
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: "default",
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
  });
  // Lower-importance channel for app/beta updates so users can mute these
  // separately from their medication reminders.
  await Notifications.setNotificationChannelAsync(BETA_NOTICE_CHANNEL, {
    name: "App updates",
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: "default",
  });
}
