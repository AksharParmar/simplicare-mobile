// Launcher-icon switching via expo-alternate-app-icons. Its native module is
// missing in Expo Go and importing the package there throws, so it's loaded
// lazily: in Expo Go these calls reject (callers already catch) instead of
// crashing the screen that imports them.
import { requireOptionalNativeModule } from "expo";
import { AppState, Platform } from "react-native";

type IconModule = typeof import("expo-alternate-app-icons");
type IconName = Parameters<IconModule["setAlternateAppIcon"]>[0];

let mod: IconModule | null | undefined;

function load(): IconModule {
  if (mod === undefined) {
    // Check for the native module before requiring the package. A require
    // that throws at runtime is reported by Metro as an uncaught error (the
    // red LogBox in Expo Go) even inside try/catch, so never let it throw.
    if (!requireOptionalNativeModule("ExpoAlternateAppIcons")) {
      mod = null;
    } else {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        mod = (require("expo-alternate-app-icons") as IconModule | undefined) ?? null;
      } catch {
        mod = null;
      }
    }
  }
  if (!mod) throw new Error("Alternate app icons aren't available in this build.");
  return mod;
}

// Android swaps icons by enabling/disabling launcher activity-aliases.
// Disabling the alias the app was launched from makes the system close the
// running task, which kicked the user out of the app mid-tap. So on Android
// the swap is queued and applied once the app goes to the background; the
// new icon is there the next time they look at the launcher.
let pending: { name: IconName } | null = null;
let listening = false;

function applyWhenBackgrounded(name: IconName): void {
  const icons = load();
  if (icons.getAppIconName() === name) {
    pending = null;
    return;
  }
  pending = { name };
  if (listening) return;
  listening = true;
  AppState.addEventListener("change", (state) => {
    if (state !== "background" || !pending) return;
    const next = pending.name;
    pending = null;
    icons.setAlternateAppIcon(next).catch(() => {});
  });
}

// True when a picked icon only takes effect after the app is backgrounded.
export const ICON_CHANGE_DEFERRED = Platform.OS === "android";

export async function resetAppIcon(): Promise<void> {
  if (ICON_CHANGE_DEFERRED) return applyWhenBackgrounded(null);
  await load().resetAppIcon();
}

export async function setAlternateAppIcon(name: IconName): Promise<void> {
  if (ICON_CHANGE_DEFERRED) return applyWhenBackgrounded(name);
  await load().setAlternateAppIcon(name);
}
