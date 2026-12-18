// Guest name entry -> creates a local (device-only) profile -> Home.
import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../lib/auth-context";
import { requestPermissions, setShowMedNames } from "../../lib/notifications";
import { DEFAULT_TAILOR, TailorSetup } from "../../src/components/feature/TailorSetup";
import { LegalFooter } from "../../src/components/feature/LegalFooter";
import { ForestBackground } from "../../src/components/layout/ForestBackground";
import { NavHeader } from "../../src/components/layout/NavHeader";
import { Button } from "../../src/components/primitives/Button";
import { Field } from "../../src/components/primitives/Field";
import { color, font } from "../../src/theme/tokens";
import { setFocus, setFollowUpDefault } from "../../src/utils/profile-prefs";

export default function LocalSetupScreen() {
  const router = useRouter();
  const { useLocal } = useAuth();
  const [name, setName] = useState("");
  const [continuing, setContinuing] = useState(false);
  const [tailor, setTailor] = useState(DEFAULT_TAILOR);

  const onContinue = async () => {
    if (continuing || !name.trim()) return;
    setContinuing(true);
    try {
      // Ask for notifications while we're still on this screen (more contextual
      // than after we land on Home).
      await requestPermissions();
      await setFocus(tailor.focus);
      await setShowMedNames(tailor.showNames);
      await setFollowUpDefault(tailor.followUp);
      // useLocal is a context method (enters local/guest mode), not a React hook.
      // eslint-disable-next-line react-hooks/rules-of-hooks
      await useLocal(name);
      // Navigate explicitly — the NavGate no longer auto-redirects local users
      // out of (auth) (guests need to be able to reach sign-up/sign-in).
      router.replace("/(app)/home" as never);
    } finally {
      setContinuing(false);
    }
  };

  return (
    <ForestBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
            contentContainerStyle={{ paddingHorizontal: 26, paddingTop: 24, paddingBottom: 40, flexGrow: 1 }}
          >
            <NavHeader light onBack={() => router.back()} />

            <View style={{ flex: 1, justifyContent: "center" }}>
              <Text style={{ fontFamily: font.serif, fontSize: 40, color: "#fff", lineHeight: 42 }}>
                What should we{"\n"}
                <Text style={{ fontFamily: font.serifItalic, color: color.sage }}>call you</Text>?
              </Text>
              <Text
                style={{
                  fontFamily: font.light,
                  fontSize: 16,
                  color: color.whiteAlpha.a70,
                  marginTop: 12,
                }}
              >
                Everything stays on this device. You can sync to the cloud anytime from the You tab.
              </Text>

              <View style={{ marginTop: 30 }}>
                <Field
                  glass
                  label="Your name"
                  value={name}
                  onChangeText={setName}
                  placeholder="e.g. Akshar"
                  autoCapitalize="words"
                  textContentType="givenName"
                  autoComplete="name-given"
                  returnKeyType="done"
                  onSubmitEditing={onContinue}
                />
              </View>

              <View style={{ marginTop: 28, marginBottom: 28 }}>
                <TailorSetup value={tailor} onChange={setTailor} />
              </View>
            </View>

            <View style={{ gap: 12 }}>
              <Button onPress={onContinue} loading={continuing} disabled={!name.trim()}>
                Continue
              </Button>
              {/* Pushed, not replaced, so Back returns here rather than to the splash. */}
              <Pressable
                onPress={() => router.push("/(auth)/sign-up" as never)}
                hitSlop={6}
                accessibilityRole="link"
              >
                <Text
                  style={{
                    fontFamily: font.regular,
                    fontSize: 13,
                    color: color.whiteAlpha.a60,
                    textAlign: "center",
                  }}
                >
                  or create an account for cloud sync
                </Text>
              </Pressable>
              <LegalFooter consent style={{ marginTop: 8 }} />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ForestBackground>
  );
}
