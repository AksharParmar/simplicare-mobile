// Root layout: providers, fonts, notification setup, and NavGate (session-based routing).
// react-native-appwrite needs the URL polyfill loaded before any SDK code runs.
import "react-native-url-polyfill/auto";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { ActivityIndicator, AppState, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "../lib/auth-context";
import {
  configureNotificationHandler,
  ensureAndroidChannel,
  rescheduleAllReminders,
  scheduleBetaNotice,
} from "../lib/notifications";
import { StoreProvider, useMaybeStore } from "../lib/store";
import { ToastProvider } from "../src/components/feature/Toast";
import { useAppFonts } from "../src/theme/fonts";
import { color } from "../src/theme/tokens";

SplashScreen.preventAutoHideAsync().catch(() => {});
// Each screen's background sets the status bar style when it gains focus
// (ForestBackground → light, LightBackground → dark). This is the default
// until one does (e.g. the loading view below, which is light).
StatusBar.setStyle("dark");
configureNotificationHandler();
ensureAndroidChannel();

const queryClient = new QueryClient();

// Foreground resyncs are throttled; account changes always resync.
const RESYNC_MIN_INTERVAL_MS = 6 * 60 * 60 * 1000;

// Keeps scheduled reminders in step with the signed-in account's meds: on
// sign-in / app launch (a fresh install or new device has none scheduled), and
// on foreground so interval meds' one-shot reminders get topped up.
function ReminderSync() {
  const store = useMaybeStore();
  const lastSync = useRef(0);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!store) return;
    const sync = async (force: boolean) => {
      if (inFlight.current) return;
      if (!force && Date.now() - lastSync.current < RESYNC_MIN_INTERVAL_MS) return;
      inFlight.current = true;
      try {
        await rescheduleAllReminders(await store.meds.list());
        lastSync.current = Date.now();
      } catch (err) {
        if (__DEV__) console.warn("[reminders] resync failed", err);
      } finally {
        inFlight.current = false;
      }
    };
    sync(true);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") sync(false);
    });
    return () => sub.remove();
  }, [store]);

  return null;
}

function NavGate() {
  const { user, isLoadingUser } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoadingUser) return;
    // Typed routes narrow `segments` per route; read it as plain strings here.
    const [first, second] = segments as string[];
    const inAuth = first === "(auth)";
    // Screens a signed-in user is still allowed to see inside (auth):
    // the recovery deep link, and the post-signup confirmation.
    const authExempt =
      inAuth &&
      (second === "reset-password" ||
        second === "onboarding-complete" ||
        second === "verify-email");
    if (!user && !inAuth) {
      router.replace("/(auth)/splash" as never);
    } else if (user?.kind === "cloud" && inAuth && !authExempt) {
      // Only bounce fully signed-in (cloud) users out of the auth flow. A LOCAL
      // (guest) user must be able to reach sign-up/sign-in to upgrade to cloud.
      router.replace("/(app)/home" as never);
    }
  }, [user, isLoadingUser, segments, router]);

  if (isLoadingUser) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: color.screen }}>
        <ActivityIndicator color={color.teal} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.screen } }}>
      {/* Swapping between the signed-out and signed-in worlds cross-fades. */}
      <Stack.Screen name="(auth)" options={{ animation: "fade" }} />
      <Stack.Screen name="(app)" options={{ animation: "fade" }} />
      {/* AnimatedModal drives these two routes' enter/exit itself. */}
      <Stack.Screen
        name="quick-add"
        options={{ presentation: "transparentModal", animation: "none", gestureEnabled: false }}
      />
      <Stack.Screen
        name="delete-medication"
        options={{ presentation: "transparentModal", animation: "none", gestureEnabled: false }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useAppFonts();

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);

  // Ensure the weekly "still in beta" notice is scheduled (idempotent; no-op
  // until the user has granted notification permission).
  useEffect(() => {
    scheduleBetaNotice();
  }, []);

  if (!fontsLoaded) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <AuthProvider>
            <StoreProvider>
              <ToastProvider>
                <NavGate />
                <ReminderSync />
              </ToastProvider>
            </StoreProvider>
          </AuthProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>
  );
}
