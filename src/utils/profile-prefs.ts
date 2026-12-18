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

// What the user mainly tracks. Only sets defaults and wording; each item's own
// kind decides how it behaves, so this never hides or quiets a medication.
export type Focus = "medications" | "supplements" | "both";

export const DEFAULT_FOCUS: Focus = "medications";

export const FOCUS_LABELS: Record<Focus, string> = {
  medications: "Medications",
  supplements: "Supplements",
  both: "Both",
};

const KEY_ICON = "prefs.app-icon";
const KEY_FOCUS = "prefs.focus";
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

// In-memory mirror of the focus pref so the tab bar and screens can render the
// right wording on their first frame and update together when it changes.
// null = never chosen (inferred from the user's items), undefined = not read yet.
let focusCache: Focus | null | undefined;
const focusListeners = new Set<(f: Focus | null) => void>();

export async function getSavedFocus(): Promise<Focus | null> {
  if (focusCache === undefined) {
    const stored = await storage.get<Focus | null>(KEY_FOCUS, null);
    if (focusCache === undefined) focusCache = stored;
  }
  return focusCache ?? null;
}

export function peekSavedFocus(): Focus | null {
  return focusCache ?? null;
}

export async function setFocus(focus: Focus): Promise<void> {
  focusCache = focus;
  focusListeners.forEach((l) => l(focus));
  await storage.set<Focus>(KEY_FOCUS, focus);
}

export function subscribeFocus(listener: (f: Focus | null) => void): () => void {
  focusListeners.add(listener);
  return () => {
    focusListeners.delete(listener);
  };
}

// For users who never chose: all supplements reads as supplements, anything
// else keeps today's medication-first app.
export function inferFocus(kinds: ("medication" | "supplement")[]): Focus {
  return kinds.length > 0 && kinds.every((k) => k === "supplement") ? "supplements" : DEFAULT_FOCUS;
}

// Whether new medications get a "still due" follow-up by default. Set during
// onboarding ("How firm should reminders be?"). Supplements never get one.
const KEY_FOLLOW_UP = "prefs.follow-up-default";

export async function getFollowUpDefault(): Promise<boolean> {
  return storage.get<boolean>(KEY_FOLLOW_UP, true);
}

export async function setFollowUpDefault(on: boolean): Promise<void> {
  await storage.set<boolean>(KEY_FOLLOW_UP, on);
}
