import dayjs from "dayjs";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { storage } from "../src/utils/storage";
import { intervalDaysOf } from "../src/utils/time";
import type { RawMed } from "./store/types";

const NOTIF_MAP_KEY = "notif-ids";
const PREF_KEY = "prefs.notifications";
const SHOW_NAMES_KEY = "prefs.notifications.show-names";
const BETA_NOTICE_ID_KEY = "beta-notice-id";
const BETA_NOTICE_CHANNEL = "updates";

// medId -> list of scheduled notification ids (one per dose time).
type NotifMap = Record<string, string[]>;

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

// Interval meds ("every N days") can't use a repeating trigger, so they get
// one-shot reminders for upcoming active days instead. These are capped (iOS
// keeps at most 64 pending notifications per app) and topped up whenever
// reminders are resynced — on sign-in and when the app comes to the foreground.
const INTERVAL_HORIZON_DAYS = 30;
const INTERVAL_MAX_PER_MED = 10;

// Upcoming dose datetimes for an interval med, anchored (day 0) on the med's
// creation date — the same rule `isActiveOn` uses for Home and the calendar.
function upcomingIntervalDoses(
  intervalDays: number,
  createdAt: string,
  times: { hour: number; minute: number }[]
): Date[] {
  const now = dayjs();
  const anchor = dayjs(createdAt).startOf("day");
  const out: Date[] = [];
  for (let i = 0; i <= INTERVAL_HORIZON_DAYS; i++) {
    const day = now.startOf("day").add(i, "day");
    const diff = day.diff(anchor, "day");
    if (diff < 0 || diff % intervalDays !== 0) continue;
    for (const t of times) {
      const at = day.hour(t.hour).minute(t.minute).second(0).millisecond(0);
      if (at.isAfter(now)) out.push(at.toDate());
    }
  }
  return out.sort((a, b) => a.getTime() - b.getTime()).slice(0, INTERVAL_MAX_PER_MED);
}

export async function scheduleMedReminder(
  med: Pick<RawMed, "id" | "name" | "dosage" | "timeHHmm" | "times" | "notify" | "frequency" | "createdAt">
): Promise<string[] | null> {
  if (med.notify === false) {
    await cancelMedReminder(med.id);
    return null;
  }

  // One reminder per dose time (fall back to the single primary time).
  const rawTimes = med.times?.length ? med.times : [med.timeHHmm];
  const parsed = rawTimes.map(parseHHmm).filter((t): t is { hour: number; minute: number } => !!t);
  if (!parsed.length) return null;

  await cancelMedReminder(med.id);

  const enabled = await isRemindersEnabled();
  if (!enabled) return null;

  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") return null;

  const showNames = await isShowMedNamesEnabled();
  const content: Notifications.NotificationContentInput = {
    title: "Time for your medication",
    body: showNames ? `${med.name} · ${med.dosage}` : "Open SimpliCare to see which dose is due.",
    data: { medId: med.id },
    sound: "default",
  };
  const intervalDays = intervalDaysOf(med.frequency);
  const triggers: Notifications.SchedulableNotificationTriggerInput[] = intervalDays
    ? upcomingIntervalDoses(intervalDays, med.createdAt, parsed).map((date) => ({
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date,
      }))
    : parsed.map((t) => ({
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: t.hour,
        minute: t.minute,
      }));

  try {
    const ids: string[] = [];
    for (const trigger of triggers) {
      ids.push(await Notifications.scheduleNotificationAsync({ content, trigger }));
    }

    const map = await readMap();
    await writeMap({ ...map, [med.id]: ids });
    return ids;
  } catch (err) {
    if (__DEV__) console.warn("[notifications] schedule failed", err);
    return null;
  }
}

export async function cancelMedReminder(medId: string): Promise<void> {
  const map = await readMap();
  const ids = idsFor(map[medId]);
  if (!ids.length) return;
  for (const id of ids) {
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      /* ignore */
    }
  }
  const { [medId]: _drop, ...rest } = map;
  await writeMap(rest);
}

export async function cancelAllReminders(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    /* ignore */
  }
  await writeMap({});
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

// Returns how many medications ended up with at least one reminder scheduled
// (meds with reminders turned off, or no valid time, don't count).
export async function rescheduleAllReminders(meds: RawMed[]): Promise<number> {
  await cancelAllReminders();
  const enabled = await isRemindersEnabled();
  if (!enabled) return 0;
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") return 0;
  let scheduled = 0;
  for (const med of meds) {
    const ids = await scheduleMedReminder(med);
    if (ids?.length) scheduled += 1;
  }
  return scheduled;
}

// iOS lets you set categories for richer notifications; not used yet but exported
// so we can attach actions ("Mark taken" / "Snooze 10 min") later without touching
// every call site.
export async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("reminders", {
    name: "Medication reminders",
    importance: Notifications.AndroidImportance.HIGH,
    sound: "default",
    vibrationPattern: [0, 250, 250, 250],
    // Respect the system "hide sensitive content on lock screen" setting.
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
