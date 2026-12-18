// Thin wrapper over expo-haptics: one vocabulary for the whole app, no-ops on
// web, and never throws (a haptic failing must not break the action it decorates).
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

const enabled = Platform.OS === "ios" || Platform.OS === "android";

function fire(run: () => Promise<void>) {
  if (!enabled) return;
  run().catch(() => {});
}

export const haptic = {
  // Buttons, tab switches, opening something.
  light: () => fire(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  // The primary "+" action, a swipe crossing its threshold.
  medium: () => fire(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  // Toggles, segmented controls, pickers.
  selection: () => fire(() => Haptics.selectionAsync()),
  // A dose marked taken, a medication saved.
  success: () => fire(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  // Destructive confirmations.
  warning: () => fire(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: () => fire(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};

export type HapticKind = keyof typeof haptic;
