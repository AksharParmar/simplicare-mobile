// Request a password-reset email.
import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../lib/auth-context";
import { ForestBackground } from "../../src/components/layout/ForestBackground";
import { NavHeader } from "../../src/components/layout/NavHeader";
import { Button } from "../../src/components/primitives/Button";
import { Field, FormError } from "../../src/components/primitives/Field";
import { Icon } from "../../src/components/primitives/Icon";
import { color, font } from "../../src/theme/tokens";

// Basic RFC-ish email shape check — catches typos/junk without being strict.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const onSubmit = async () => {
    if (submitting) return;
    setError(null);
    if (!email.trim()) return setError("Enter your email.");
    if (!EMAIL_RE.test(email.trim())) return setError("Please enter a valid email address.");
    setSubmitting(true);
    // Backend failures come back already mapped to a friendly message
    // (authErrorMessage); the raw one is only logged in development.
    const err = await requestPasswordReset(email);
    setSubmitting(false);
    if (err) setError(err);
    else setSent(true);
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
            contentContainerStyle={{ paddingHorizontal: 26, paddingTop: 24, paddingBottom: 40 }}
          >
            <NavHeader light onBack={() => router.back()} />

            {!sent ? (
              <>
                <Text style={{ fontFamily: font.serif, fontSize: 38, color: "#fff", marginTop: 10 }}>
                  Reset password.
                </Text>
                <Text
                  style={{
                    fontFamily: font.light,
                    fontSize: 16,
                    color: color.whiteAlpha.a70,
                    marginTop: 10,
                  }}
                >
                  Enter your email and we&apos;ll send a reset link.
                </Text>
                <View style={{ marginTop: 28, gap: 16 }}>
                  <Field
                    glass
                    label="Email address"
                    value={email}
                    onChangeText={(v) => {
                      setEmail(v);
                      setError(null);
                    }}
                    placeholder="you@example.com"
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    autoComplete="email"
                    returnKeyType="send"
                    onSubmitEditing={onSubmit}
                  />
                  <FormError glass message={error} />
                  <Button onPress={onSubmit} loading={submitting}>
                    Send reset link
                  </Button>
                </View>
              </>
            ) : (
              <View style={{ marginTop: 24, gap: 18, alignItems: "flex-start" }}>
                <View
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: 32,
                    backgroundColor: color.teal,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Icon name="Check" size={32} color="#fff" strokeWidth={2.4} />
                </View>
                <Text style={{ fontFamily: font.serif, fontSize: 34, color: "#fff" }}>
                  Check your inbox.
                </Text>
                <Text
                  style={{
                    fontFamily: font.light,
                    fontSize: 16,
                    color: color.whiteAlpha.a72,
                  }}
                >
                  We sent a reset link to your email. It may take a minute to arrive.
                </Text>
                <View style={{ height: 8 }} />
                <Button variant="glass" onPress={() => router.replace("/(auth)/sign-in" as never)}>
                  Back to sign in
                </Button>
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ForestBackground>
  );
}
