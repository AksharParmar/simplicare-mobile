// Stack layout for the signed-out / onboarding screens.
import { Stack } from "expo-router";
import { Platform } from "react-native";

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        // Forward steps (sign-in → sign-up, onboarding) read as a journey, so
        // they push sideways; the splash itself just fades in.
        animation: Platform.OS === "ios" ? "default" : "slide_from_right",
        gestureEnabled: true,
      }}
    >
      <Stack.Screen name="splash" options={{ animation: "fade" }} />
    </Stack>
  );
}
