// Email/password sign-in.
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  type TextInputInstance,
  View,
} from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../lib/auth-context";
import { LegalFooter } from "../../src/components/feature/LegalFooter";
import { OrDivider, SocialAuthButtons } from "../../src/components/feature/SocialAuthButtons";
import { ForestBackground } from "../../src/components/layout/ForestBackground";
import { NavHeader } from "../../src/components/layout/NavHeader";
import { Field, FormError } from "../../src/components/primitives/Field";
import { GlassPill } from "../../src/components/primitives/GlassPill";
import { Wordmark } from "../../src/components/primitives/Wordmark";
import { enterUp } from "../../src/theme/motion";
import { color, font } from "../../src/theme/tokens";
import { haptic } from "../../src/utils/haptics";

// Basic RFC-ish email shape check — catches typos/junk without being strict.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignInScreen() {
  const router = useRouter();
  const { signIn } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  // Fixing a field clears the message about it.
  const edited = (set: (v: string) => void) => (v: string) => {
    set(v);
    setError(null);
  };

  const onSubmit = async () => {
    if (submitting) return;
    setError(null);
    if (!email.trim() || !password) {
      haptic.error();
      (email.trim() ? passwordRef : emailRef).current?.focus();
      setError("Enter your email and password.");
      return;
    }
    if (!EMAIL_RE.test(email.trim())) {
      haptic.error();
      emailRef.current?.focus();
      setError("Please enter a valid email address.");
      return;
    }
    setSubmitting(true);
    const err = await signIn(email, password);
    setSubmitting(false);
    if (err) {
      haptic.error();
      setError(err);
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
            contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 26, paddingTop: 12, paddingBottom: 24 }}
          >
            <NavHeader
              light
              onBack={() =>
                router.canGoBack() ? router.back() : router.replace("/(auth)/splash" as never)
              }
            />
            <Animated.View entering={enterUp(0)}>
              <Wordmark size={24} light />
            </Animated.View>
            <Animated.Text
              entering={enterUp(1)}
              style={{
                fontFamily: font.serif,
                fontSize: 40,
                color: "#fff",
                marginTop: 30,
                lineHeight: 41,
              }}
            >
              Welcome back.
            </Animated.Text>
            <Animated.Text
              entering={enterUp(2)}
              style={{
                fontFamily: font.light,
                fontSize: 16,
                color: color.whiteAlpha.a70,
                marginTop: 10,
              }}
            >
              Sign in to continue your routine.
            </Animated.Text>

            <View style={{ marginTop: 30, gap: 16 }}>
              <Animated.View entering={enterUp(3)}>
                <Field
                  glass
                  label="Email address"
                  value={email}
                  onChangeText={edited(setEmail)}
                  placeholder="you@example.com"
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  autoComplete="email"
                  inputRef={emailRef}
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                />
              </Animated.View>
              <Animated.View entering={enterUp(4)}>
                <Field
                  glass
                  label="Password"
                  value={password}
                  onChangeText={edited(setPassword)}
                  placeholder="Your password"
                  secureTextEntry
                  textContentType="password"
                  autoComplete="password"
                  inputRef={passwordRef}
                  returnKeyType="go"
                  onSubmitEditing={onSubmit}
                />
                <Pressable
                  onPress={() => router.push("/(auth)/forgot-password" as never)}
                  hitSlop={6}
                  accessibilityRole="link"
                  style={{ alignSelf: "flex-end", marginTop: 12 }}
                >
                  <Text style={{ fontFamily: font.regular, fontSize: 14, color: color.sage }}>
                    Forgot password?
                  </Text>
                </Pressable>
              </Animated.View>

              {/* Reserves its lines, so the buttons below never jump. */}
              <FormError glass message={error} />

              <Animated.View entering={enterUp(5)} style={{ marginTop: 4, gap: 10 }}>
                <GlassPill tone="light" onPress={onSubmit} loading={submitting}>
                  Sign in
                </GlassPill>

                <OrDivider />
                {/* A successful sign-in flips `user`; NavGate then routes to home. */}
                <SocialAuthButtons onStart={() => setError(null)} onError={setError} disabled={submitting} />

                <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 6 }}>
                  <View style={{ flex: 1, height: 1, backgroundColor: color.whiteAlpha.a14 }} />
                  <Text style={{ fontFamily: font.regular, fontSize: 12, color: color.whiteAlpha.a60 }}>
                    New here?
                  </Text>
                  <View style={{ flex: 1, height: 1, backgroundColor: color.whiteAlpha.a14 }} />
                </View>

                <GlassPill onPress={() => router.replace("/(auth)/sign-up" as never)}>
                  Create an account
                </GlassPill>
              </Animated.View>

              <Animated.View entering={FadeIn.duration(400).delay(600)}>
                <Pressable
                  onPress={() => router.replace("/(auth)/local-setup" as never)}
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
                    or use without an account
                  </Text>
                </Pressable>
              </Animated.View>
            </View>

            <Animated.View entering={FadeIn.duration(400).delay(700)} style={{ marginTop: "auto", paddingTop: 28 }}>
              <LegalFooter />
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ForestBackground>
  );
}
