// Signed-in app layout: the tab group at the root of a stack. Everything else
// (medication detail/edit, calendar, settings pages, scan) pushes over the tabs
// with the platform's native push transition and swipe-back.
import { Stack } from "expo-router";
import { Platform } from "react-native";
import { color } from "../../src/theme/tokens";

export default function AppLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: Platform.OS === "ios" ? "default" : "slide_from_right",
        gestureEnabled: true,
        fullScreenGestureEnabled: true,
        contentStyle: { backgroundColor: color.screen },
      }}
    >
      <Stack.Screen name="(tabs)" />
      {/* The camera feels better rising into place than sliding sideways. */}
      <Stack.Screen name="scan/index" options={{ animation: "slide_from_bottom", gestureDirection: "vertical" }} />
    </Stack>
  );
}
