import { Platform } from "react-native";
import { storage } from "./storage";

export type AppIconKey =
  | "monogram-forest"
  | "monogram-teal"
  | "monogram-pale"
  | "capsule-forest"
  | "capsule-teal";

export const APP_ICON_KEYS: AppIconKey[] = [
  "monogram-forest",
  "monogram-teal",
  "monogram-pale",
  "capsule-forest",
  "capsule-teal",
];

export const APP_ICON_LABELS: Record<AppIconKey, string> = {
  "monogram-forest": "Monogram",
  "monogram-teal": "Teal",
  "monogram-pale": "Pale",
  "capsule-forest": "Capsule",
  "capsule-teal": "Capsule teal",
};

// The launcher default differs per platform: Android ships the capsule,
// iOS ships the monogram (both set in app.json). Selecting the default in the
// picker resets to the manifest icon instead of enabling an alias.
export const DEFAULT_ICON: AppIconKey = Platform.OS === "android" ? "capsule-forest" : "monogram-forest";

// Alias names registered with the expo-alternate-app-icons plugin (app.json).
export const APP_ICON_ALIAS: Record<AppIconKey, string> = {
  "monogram-forest": "MonogramForest",
  "monogram-teal": "MonogramTeal",
  "monogram-pale": "MonogramPale",
  "capsule-forest": "CapsuleForest",
  "capsule-teal": "CapsuleTeal",
};

// Which screen the center "+" button opens.
export type AddAction = "manual" | "scan";

export const ADD_ACTION_LABELS: Record<AddAction, string> = {
  manual: "Manual",
  scan: "Scan",
};

// Used until the user picks one. Label scanning is cloud-only, so a guest's
// "+" would only reach a sign-in gate: guests default to manual entry.
export function defaultAddAction(isLocal: boolean): AddAction {
  return isLocal ? "manual" : "scan";
}

// How the My Medications calendar renders. "agenda" = time-sorted lists,
// "grid" = Google-Calendar hour rows, "hybrid" = month grid + per-day grid.
export type CalendarStyle = "agenda" | "grid" | "hybrid";

export const CALENDAR_STYLES: CalendarStyle[] = ["agenda", "grid", "hybrid"];

export const CALENDAR_STYLE_LABELS: Record<CalendarStyle, string> = {
  agenda: "Agenda",
  grid: "Time grid",
  hybrid: "Hybrid",
};

export const DEFAULT_CALENDAR_STYLE: CalendarStyle = "agenda";

// The day/week/month range the calendar opens on.
export type CalendarRange = "day" | "week" | "month";

export const DEFAULT_CALENDAR_RANGE: CalendarRange = "week";

const KEY_ICON = "prefs.app-icon";
const KEY_PHOTO = "prefs.profile-photo";
const KEY_ADD_ACTION = "prefs.add-action";
const KEY_CALENDAR_STYLE = "prefs.calendar-style";
const KEY_CALENDAR_RANGE = "prefs.calendar-range";

export async function getCalendarStyle(): Promise<CalendarStyle> {
  return storage.get<CalendarStyle>(KEY_CALENDAR_STYLE, DEFAULT_CALENDAR_STYLE);
}

export async function setCalendarStyle(style: CalendarStyle): Promise<void> {
  await storage.set<CalendarStyle>(KEY_CALENDAR_STYLE, style);
}

export async function getCalendarRange(): Promise<CalendarRange> {
  return storage.get<CalendarRange>(KEY_CALENDAR_RANGE, DEFAULT_CALENDAR_RANGE);
}

export async function setCalendarRange(range: CalendarRange): Promise<void> {
  await storage.set<CalendarRange>(KEY_CALENDAR_RANGE, range);
}

// In-memory mirror of the add-action pref so the "+" button can navigate on
// the frame it's released instead of waiting on an encrypted storage read.
// Only an explicit choice is stored; null means "never chosen" (the default
// then depends on the account kind, see defaultAddAction). undefined = not
// read from storage yet.
let addActionCache: AddAction | null | undefined;
const addActionListeners = new Set<(a: AddAction) => void>();

export async function getSavedAddAction(): Promise<AddAction | null> {
  if (addActionCache === undefined) {
    const stored = await storage.get<AddAction | null>(KEY_ADD_ACTION, null);
    // A choice made while the read was in flight wins.
    if (addActionCache === undefined) addActionCache = stored;
  }
  return addActionCache ?? null;
}

export function peekSavedAddAction(): AddAction | null {
  return addActionCache ?? null;
}

export async function setAddAction(action: AddAction): Promise<void> {
  addActionCache = action;
  addActionListeners.forEach((l) => l(action));
  await storage.set<AddAction>(KEY_ADD_ACTION, action);
}

export function subscribeAddAction(listener: (a: AddAction) => void): () => void {
  addActionListeners.add(listener);
  return () => {
    addActionListeners.delete(listener);
  };
}

export async function getAppIcon(): Promise<AppIconKey> {
  return storage.get<AppIconKey>(KEY_ICON, DEFAULT_ICON);
}

export async function setAppIcon(key: AppIconKey): Promise<void> {
  await storage.set<AppIconKey>(KEY_ICON, key);
}

export async function getProfilePhoto(): Promise<string | null> {
  return storage.get<string | null>(KEY_PHOTO, null);
}

export async function setProfilePhoto(uri: string | null): Promise<void> {
  await storage.set<string | null>(KEY_PHOTO, uri);
}
