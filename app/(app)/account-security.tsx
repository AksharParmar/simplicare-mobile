// Account: email, change password, sign out, delete account.
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { account } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { LightBackground } from "../../src/components/layout/LightBackground";
import { NavHeader } from "../../src/components/layout/NavHeader";
import { Button } from "../../src/components/primitives/Button";
import { Field } from "../../src/components/primitives/Field";
import { Pill } from "../../src/components/primitives/Pill";
import { color, font } from "../../src/theme/tokens";

export default function AccountSecurityScreen() {
  const router = useRouter();
  const { user, isLocal, signOut, deleteAccount } = useAuth();

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [changingPw, setChangingPw] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [status, setStatus] = useState<{ kind: "info" | "error"; msg: string } | null>(null);

  const toast = (kind: "info" | "error", msg: string) => {
    setStatus({ kind, msg });
    setTimeout(() => setStatus(null), 2200);
  };

  const onChangePassword = async () => {
    if (!oldPassword || !newPassword) return toast("error", "Fill both fields.");
    if (newPassword.length < 8) return toast("error", "New password must be 8+ characters.");
    setChangingPw(true);
    try {
      await account.updatePassword(newPassword, oldPassword);
      setOldPassword("");
      setNewPassword("");
      toast("info", "Password changed.");
    } catch (e) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: unknown }).message)
          : "Couldn't change password.";
      toast("error", msg);
    } finally {
      setChangingPw(false);
    }
  };

  // Real in-app deletion (App Store 5.1.1(v) / GDPR). Runs the `delete-account`
  // action folded into the chat function, which purges the user's data and
  // deletes their account server-side.
  const onDeleteAccount = () => {
    Alert.alert(
      "Delete account?",
      "This permanently removes your account, medications, history, and photo from our servers. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setDeleting(true);
            const err = await deleteAccount();
            setDeleting(false);
            if (err) toast("error", err);
            // On success user becomes null and NavGate routes to the auth flow.
          },
        },
      ]
    );
  };

  return (
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 56 }}
            showsVerticalScrollIndicator={false}
          >
            <NavHeader title="Account & security" onBack={() => router.back()} />

            {isLocal ? (
              <View style={{ alignItems: "center", marginTop: 60 }}>
                <Pill tone="pale">Local mode — no account to manage</Pill>
                <Text
                  style={{
                    fontFamily: font.regular,
                    fontSize: 14,
                    color: color.gray,
                    textAlign: "center",
                    marginTop: 16,
                    paddingHorizontal: 28,
                    lineHeight: 20,
                  }}
                >
                  You&apos;re using Simplicare without an account. There&apos;s no password to change. Sign up to enable account
                  management.
                </Text>
              </View>
            ) : (
              <>
                <Text style={{ fontFamily: font.serif, fontSize: 30, color: color.ink, marginTop: 8 }}>
                  Account
                </Text>
                <View style={[styles.card, { marginTop: 18 }]}>
                  <View style={styles.kv}>
                    <Text style={styles.k}>Email</Text>
                    <Text style={styles.v} numberOfLines={1}>
                      {user?.kind === "cloud" ? user.email : ""}
                    </Text>
                  </View>
                </View>

                <Text
                  style={{
                    fontFamily: font.medium,
                    fontSize: 11,
                    letterSpacing: 1,
                    textTransform: "uppercase",
                    color: color.gray,
                    marginTop: 26,
                    marginBottom: 10,
                    marginLeft: 4,
                  }}
                >
                  Change password
                </Text>
                <View style={styles.card}>
                  <Field
                    label="Current password"
                    value={oldPassword}
                    onChangeText={setOldPassword}
                    placeholder="••••••••"
                    secureTextEntry
                    textContentType="password"
                  />
                  <View style={{ height: 12 }} />
                  <Field
                    label="New password"
                    value={newPassword}
                    onChangeText={setNewPassword}
                    placeholder="At least 8 characters"
                    secureTextEntry
                    textContentType="newPassword"
                  />
                  <Button
                    variant={oldPassword && newPassword.length >= 8 ? "primary" : "ghost"}
                    onPress={onChangePassword}
                    loading={changingPw}
                    disabled={changingPw || !oldPassword || newPassword.length < 8}
                    style={{ marginTop: 14 }}
                  >
                    Change password
                  </Button>
                </View>

                <Text
                  style={{
                    fontFamily: font.medium,
                    fontSize: 11,
                    letterSpacing: 1,
                    textTransform: "uppercase",
                    color: color.gray,
                    marginTop: 26,
                    marginBottom: 10,
                    marginLeft: 4,
                  }}
                >
                  Danger zone
                </Text>
                <View style={styles.card}>
                  <Button variant="ghost" onPress={signOut}>
                    Sign out
                  </Button>
                  <View style={{ height: 10 }} />
                  <Button variant="danger" onPress={onDeleteAccount} loading={deleting} disabled={deleting}>
                    Delete account
                  </Button>
                </View>
              </>
            )}

            {status ? (
              <Text
                style={{
                  fontFamily: font.regular,
                  fontSize: 13,
                  color: status.kind === "error" ? color.danger : color.teal,
                  marginTop: 18,
                  textAlign: "center",
                }}
              >
                {status.msg}
              </Text>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LightBackground>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: color.hairline,
    padding: 16,
  },
  kv: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  k: {
    fontFamily: font.regular,
    fontSize: 13,
    color: color.gray,
  },
  v: {
    fontFamily: font.medium,
    fontSize: 15,
    color: color.ink,
    maxWidth: "70%",
  },
});
