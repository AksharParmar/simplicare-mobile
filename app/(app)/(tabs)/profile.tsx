// 'You' tab: profile, settings menu, app-icon picker, sign out.
import { useFocusEffect, useRouter, useScrollToTop } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../../lib/auth-context";
import { isRemindersEnabled } from "../../../lib/notifications";
import { useToast } from "../../../src/components/feature/Toast";
import { AppIconPicker } from "../../../src/components/feature/AppIconPicker";
import { AvatarPicker } from "../../../src/components/feature/AvatarPicker";
import { SettingRow, SettingsGroup } from "../../../src/components/feature/SettingsGroup";
import { LightBackground } from "../../../src/components/layout/LightBackground";
import { Button } from "../../../src/components/primitives/Button";
import { Field } from "../../../src/components/primitives/Field";
import { GlassCard } from "../../../src/components/primitives/GlassCard";
import { Icon } from "../../../src/components/primitives/Icon";
import { Pill } from "../../../src/components/primitives/Pill";
import { Wordmark } from "../../../src/components/primitives/Wordmark";
import { useFocusPref } from "../../../src/hooks/useFocusPref";
import { useAiConsent } from "../../../src/hooks/useAiConsent";
import { revokeAiConsent } from "../../../src/utils/ai-consent";
import { useProfilePhoto } from "../../../src/hooks/useProfilePhoto";
import { color, font } from "../../../src/theme/tokens";
import {
  ICON_CHANGE_DEFERRED,
  resetAppIcon,
  setAlternateAppIcon,
} from "../../../src/utils/app-icon";
import {
  type AddAction,
  ADD_ACTION_LABELS,
  APP_ICON_ALIAS,
  type AppIconKey,
  CALENDAR_STYLE_LABELS,
  CALENDAR_STYLES,
  type CalendarStyle,
  DEFAULT_CALENDAR_STYLE,
  DEFAULT_ICON,
  defaultAddAction,
  FOCUS_LABELS,
  getAppIcon,
  getCalendarStyle,
  getSavedAddAction,
  peekSavedAddAction,
  setAddAction as savePrefAddAction,
  setAppIcon as savePrefIcon,
  setCalendarStyle as savePrefCalendarStyle,
} from "../../../src/utils/profile-prefs";

export default function ProfileScreen() {
  const { user, isLocal, refreshUser, signOut, updateLocalName } = useAuth();
  const router = useRouter();
  const focus = useFocusPref();

  const [displayName, setDisplayName] = useState(user?.name ?? "");
  const [editingName, setEditingName] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [iconKey, setIconKey] = useState<AppIconKey>(DEFAULT_ICON);
  // Null until chosen: guests then default to Manual (they can't scan).
  const [savedAddAction, setSavedAddAction] = useState<AddAction | null>(peekSavedAddAction);
  const addAction = savedAddAction ?? defaultAddAction(isLocal);
  const [calStyle, setCalStyle] = useState<CalendarStyle>(DEFAULT_CALENDAR_STYLE);
  const { uri: photoUri, save: savePhoto, saving: savingPhoto } = useProfilePhoto();
  const [remindersOn, setRemindersOn] = useState(true);
  const toast = useToast();
  const aiConsent = useAiConsent();
  // Turning sharing off is immediate; turning it on happens where it's used
  // (the assistant or scanner asks before the first send).
  const onAiSharing = async () => {
    if (aiConsent === "granted") {
      await revokeAiConsent();
      toast("info", "AI sharing is off. Nothing is sent until you allow it again.");
    } else {
      router.push("/(app)/ai-chat" as never);
    }
  };
  // Re-tapping the You tab scrolls back to the top, like Home and Meds.
  const scrollRef = useRef<ScrollViewInstance>(null);
  useScrollToTop(scrollRef);

  useEffect(() => {
    setDisplayName(user?.name ?? "");
  }, [user?.name]);

  useEffect(() => {
    getAppIcon().then((key) => {
      setIconKey(key);
      // Android activity-alias switches can be undone by a reinstall (e.g.
      // dev builds) — re-queue the saved choice so the launcher converges.
      // The swap is applied on background and skipped when already in sync.
      if (Platform.OS === "android") {
        (key === DEFAULT_ICON ? resetAppIcon() : setAlternateAppIcon(APP_ICON_ALIAS[key])).catch(
          () => {}
        );
      }
    });
    getSavedAddAction().then(setSavedAddAction);
    getCalendarStyle().then(setCalStyle);
  }, []);

  useFocusEffect(
    useCallback(() => {
      isRemindersEnabled().then(setRemindersOn);
    }, [])
  );

  const onChangePhoto = async (next: string | null) => {
    try {
      await savePhoto(next);
    } catch (e) {
      toast("error", readMsg(e, "Couldn't save photo."));
    }
  };

  // Persist the choice, then swap the real launcher icon (alternate icon on
  // iOS; activity-alias on Android, deferred until the app is backgrounded —
  // see app-icon.ts). Selecting the platform default resets to the manifest
  // icon rather than enabling an alias.
  const onChangeIcon = async (key: AppIconKey) => {
    const previous = iconKey;
    setIconKey(key);
    try {
      if (key === DEFAULT_ICON) {
        await resetAppIcon();
      } else {
        await setAlternateAppIcon(APP_ICON_ALIAS[key]);
      }
      // Only remember the choice once the launcher actually accepted it.
      await savePrefIcon(key);
    } catch {
      setIconKey(previous);
      toast("error", "Couldn't change the launcher icon on this build.");
    }
  };

  const onToggleAddAction = async () => {
    const next: AddAction = addAction === "manual" ? "scan" : "manual";
    setSavedAddAction(next);
    await savePrefAddAction(next);
  };

  const onCycleCalendarStyle = async () => {
    const i = CALENDAR_STYLES.indexOf(calStyle);
    const next = CALENDAR_STYLES[(i + 1) % CALENDAR_STYLES.length];
    setCalStyle(next);
    await savePrefCalendarStyle(next);
  };

  const onSaveName = async () => {
    if (!displayName.trim()) return toast("error", "Name can't be empty.");
    if (displayName.trim() === (user?.name ?? "")) {
      setEditingName(false);
      return;
    }
    setSavingName(true);
    try {
      if (isLocal) {
        await updateLocalName(displayName.trim());
      } else {
        const { account } = await import("../../../lib/appwrite");
        await account.updateName(displayName.trim());
        await refreshUser();
      }
      setEditingName(false);
      toast("info", "Name updated.");
    } catch (e) {
      toast("error", readMsg(e, "Couldn't update name."));
    } finally {
      setSavingName(false);
    }
  };

  const onSignOut = () => {
    if (isLocal) {
      Alert.alert(
        "Sign out of local mode?",
        "Your medications stay on this device. Tap 'Use without an account' to come back.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Sign out", style: "destructive", onPress: () => signOut() },
        ]
      );
    } else {
      signOut();
    }
  };

  const onSyncToCloud = () => {
    Alert.alert(
      "Sync to cloud",
      "Create an account to back up your data and use Simplicare across devices.",
      [
        { text: "Not now", style: "cancel" },
        { text: "Continue", onPress: () => router.push("/(auth)/sign-up" as never) },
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
            ref={scrollRef}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 130 }}
            showsVerticalScrollIndicator={false}
          >
            {/* A tab root, so no back chevron: the wordmark row the other tabs use. */}
            <View style={{ flexDirection: "row", alignItems: "center", minHeight: 38, paddingTop: 4, paddingBottom: 12 }}>
              <Wordmark size={20} />
            </View>

            {/* Avatar + name + email */}
            <View style={{ alignItems: "center", marginTop: 12, gap: 12 }}>
              <AvatarPicker uri={photoUri} onChange={onChangePhoto} size={96} saving={savingPhoto} />
              {editingName ? (
                <View style={{ width: "100%", maxWidth: 320, gap: 10 }}>
                  <Field
                    label="Your name"
                    value={displayName}
                    onChangeText={setDisplayName}
                    autoCapitalize="words"
                  />
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <Button
                      variant="ghost"
                      onPress={() => {
                        setDisplayName(user?.name ?? "");
                        setEditingName(false);
                      }}
                      fullWidth={false}
                      style={{ flex: 1 }}
                    >
                      Cancel
                    </Button>
                    <Button onPress={onSaveName} loading={savingName} fullWidth={false} style={{ flex: 1 }}>
                      Save
                    </Button>
                  </View>
                </View>
              ) : (
                <Pressable
                  onPress={() => setEditingName(true)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityHint="Edit your name"
                >
                  <Text style={{ fontFamily: font.serif, fontSize: 32, color: color.ink, textAlign: "center" }}>
                    {user?.name?.trim() || "Welcome"}
                  </Text>
                </Pressable>
              )}
              {isLocal ? (
                <Pill tone="pale" leftIcon={<Icon name="Shield" size={12} color={color.forest} />}>
                  Local only
                </Pill>
              ) : user?.kind === "cloud" ? (
                <Text style={{ fontFamily: font.regular, fontSize: 14, color: color.gray }}>
                  {user.email}
                </Text>
              ) : null}
            </View>

            {/* Local: Sync to cloud CTA */}
            {isLocal ? (
              <Pressable onPress={onSyncToCloud}>
                <GlassCard
                  variant="glassLight"
                  style={{
                    marginTop: 24,
                    padding: 16,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 14,
                  }}
                >
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 14,
                      backgroundColor: color.teal,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Icon name="Sparkles" size={20} color="#fff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: font.medium, fontSize: 15, color: color.ink }}>
                      Sync to cloud
                    </Text>
                    <Text
                      style={{
                        fontFamily: font.regular,
                        fontSize: 13,
                        color: color.gray,
                        marginTop: 2,
                      }}
                    >
                      Back up your data and use across devices.
                    </Text>
                  </View>
                  <Icon name="ChevronRight" size={20} color={color.gray} />
                </GlassCard>
              </Pressable>
            ) : null}

            {/* CARE */}
            <SectionHeader>Care</SectionHeader>
            <SettingsGroup>
              <SettingRow
                icon={focus === "supplements" ? "Leaf" : "Pill"}
                label="What you track"
                rightText={FOCUS_LABELS[focus]}
                onPress={() => router.push("/(app)/tracking" as never)}
              />
              <SettingRow
                icon="Bell"
                label="Reminders"
                rightText={remindersOn ? "On" : "Off"}
                onPress={() => router.push("/(app)/reminders" as never)}
              />
              <SettingRow
                icon="Calendar"
                label="Adherence"
                onPress={() => router.push("/(app)/calendar" as never)}
              />
              <SettingRow
                icon="Flame"
                label="Streak & stats"
                onPress={() => router.push("/(app)/stats" as never)}
              />
              <SettingRow
                icon="Sparkles"
                label="SimpliCare AI"
                onPress={() => router.push("/(app)/ai-chat" as never)}
              />
              <SettingRow
                icon="Shield"
                label="AI data sharing"
                rightText={aiConsent === "granted" ? "On" : "Off"}
                onPress={onAiSharing}
              />
              <SettingRow
                icon="Plus"
                label="Add button opens"
                rightText={ADD_ACTION_LABELS[addAction]}
                onPress={onToggleAddAction}
              />
              <SettingRow
                icon="Calendar"
                label="Calendar view"
                rightText={CALENDAR_STYLE_LABELS[calStyle]}
                onPress={onCycleCalendarStyle}
                isLast
              />
            </SettingsGroup>

            {/* APPEARANCE · APP ICON */}
            <SectionHeader>Appearance · App icon</SectionHeader>
            <AppIconPicker selected={iconKey} onSelect={onChangeIcon} />
            <Text style={styles.iconHint}>
              {ICON_CHANGE_DEFERRED
                ? "Changes your app icon on the home screen. The new icon appears after you leave the app."
                : "Changes your app icon on the home screen. It may take a moment to update."}
            </Text>

            {/* ACCOUNT */}
            <SectionHeader>Account</SectionHeader>
            <SettingsGroup>
              <SettingRow
                icon="Shield"
                label="Account & security"
                onPress={() => router.push("/(app)/account-security" as never)}
              />
              <SettingRow
                icon="Info"
                label="Help & support"
                onPress={() => router.push("/(app)/help" as never)}
              />
              <SettingRow
                icon="Shield"
                label="Privacy policy"
                onPress={() => router.push("/(app)/privacy" as never)}
              />
              <SettingRow
                icon="Info"
                label="Terms of service"
                onPress={() => router.push("/(app)/terms" as never)}
                isLast
              />
            </SettingsGroup>


            <Button variant="ghost" onPress={onSignOut} style={{ marginTop: 28 }}>
              Sign out
            </Button>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LightBackground>
  );
}

function SectionHeader({ children }: { children: string }) {
  return (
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
      {children}
    </Text>
  );
}

function readMsg(e: unknown, fallback: string): string {
  if (e && typeof e === "object" && "message" in e && typeof (e as { message: unknown }).message === "string") {
    return (e as { message: string }).message;
  }
  return fallback;
}

const styles = StyleSheet.create({
  iconHint: {
    fontFamily: font.regular,
    fontSize: 11,
    color: color.gray,
    marginTop: 8,
    marginHorizontal: 6,
    lineHeight: 16,
  },
});
