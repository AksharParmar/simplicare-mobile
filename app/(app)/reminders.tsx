// Reminder / notification settings.
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  cancelAllReminders,
  getQuietHours,
  isRemindersEnabled,
  isShowMedNamesEnabled,
  type QuietHoursPref,
  setQuietHours,
  rescheduleAllReminders,
  requestPermissions,
  setRemindersEnabled,
  setShowMedNames,
} from "../../lib/notifications";
import { useStore } from "../../lib/store";
import { TimePicker } from "../../src/components/feature/TimePicker";
import { useToast } from "../../src/components/feature/Toast";
import { LightBackground } from "../../src/components/layout/LightBackground";
import { NavHeader } from "../../src/components/layout/NavHeader";
import { Icon } from "../../src/components/primitives/Icon";
import { Toggle } from "../../src/components/primitives/Toggle";
import { color, font } from "../../src/theme/tokens";

export default function RemindersScreen() {
  const router = useRouter();
  const store = useStore();
  const [enabled, setEnabled] = useState(true);
  const [showNames, setShowNamesState] = useState(false);
  const [quiet, setQuiet] = useState<QuietHoursPref>({ enabled: false, start: "22:00", end: "07:00" });
  const toast = useToast();

  useFocusEffect(
    useCallback(() => {
      isRemindersEnabled().then(setEnabled);
      isShowMedNamesEnabled().then(setShowNamesState);
      getQuietHours().then(setQuiet);
    }, [])
  );

  const onToggle = async (next: boolean) => {
    if (next) {
      const granted = await requestPermissions();
      if (!granted) {
        toast("error", "Notification permission needed. Enable it in Settings.");
        return;
      }
      await setRemindersEnabled(true);
      setEnabled(true);
      try {
        const count = await rescheduleAllReminders(await store.meds.list());
        // A med can have several doses (and interval meds several dates), so
        // count medications, not notifications.
        toast(
          "info",
          count > 0
            ? `Reminders on for ${count} medication${count === 1 ? "" : "s"}.`
            : "Reminders on."
        );
      } catch {
        toast("error", "Couldn't schedule reminders.");
      }
    } else {
      await setRemindersEnabled(false);
      await cancelAllReminders();
      setEnabled(false);
      toast("info", "Reminders off.");
    }
  };

  // Quiet hours only change how reminders are delivered, so replan to apply.
  const onChangeQuiet = async (next: QuietHoursPref) => {
    setQuiet(next);
    await setQuietHours(next);
    if (!enabled) return;
    try {
      await rescheduleAllReminders(await store.meds.list());
    } catch {
      toast("error", "Couldn't update reminders.");
    }
  };

  // Already-scheduled reminders carry their text, so reschedule to apply.
  const onToggleNames = async (next: boolean) => {
    await setShowMedNames(next);
    setShowNamesState(next);
    if (enabled) {
      try {
        await rescheduleAllReminders(await store.meds.list());
      } catch {
        toast("error", "Couldn't update reminders.");
        return;
      }
    }
    toast("info", next ? "Reminders will name the medication." : "Reminders won't name the medication.");
  };

  return (
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 56 }}
          showsVerticalScrollIndicator={false}
        >
          <NavHeader title="Reminders" onBack={() => router.back()} />

          <Text style={{ fontFamily: font.serif, fontSize: 34, color: color.ink, marginTop: 8 }}>
            Get a nudge when{"\n"}it&apos;s time.
          </Text>
          <Text style={{ fontFamily: font.regular, fontSize: 15, color: color.gray, marginTop: 8 }}>
            We send a local notification at each medication&apos;s scheduled time.
          </Text>

          <View style={styles.card}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={{ fontFamily: font.medium, fontSize: 16, color: color.ink }}>
                  Daily reminders
                </Text>
                <Text
                  style={{
                    fontFamily: font.regular,
                    fontSize: 13,
                    color: color.gray,
                    marginTop: 2,
                  }}
                >
                  Notify me when a dose is due
                </Text>
              </View>
              <Toggle value={enabled} onValueChange={onToggle} />
            </View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginTop: 16,
              }}
            >
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={{ fontFamily: font.medium, fontSize: 16, color: color.ink }}>
                  Show medication names
                </Text>
                <Text
                  style={{
                    fontFamily: font.regular,
                    fontSize: 13,
                    color: color.gray,
                    marginTop: 2,
                  }}
                >
                  Names can appear on your lock screen
                </Text>
              </View>
              <Toggle value={showNames} onValueChange={onToggleNames} />
            </View>
          </View>

          <View style={[styles.card, { marginTop: 14 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={{ fontFamily: font.medium, fontSize: 16, color: color.ink }}>Quiet hours</Text>
                <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, marginTop: 2, lineHeight: 18 }}>
                  Supplement reminders arrive silently and follow-ups are skipped. Medication reminders still
                  ring.
                </Text>
              </View>
              <Toggle value={quiet.enabled} onValueChange={(v) => onChangeQuiet({ ...quiet, enabled: v })} />
            </View>
            {quiet.enabled ? (
              <View style={{ gap: 10, marginTop: 14 }}>
                <View style={{ gap: 6 }}>
                  <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray }}>From</Text>
                  <TimePicker label="Quiet hours start" value={quiet.start} onChange={(start) => onChangeQuiet({ ...quiet, start })} />
                </View>
                <View style={{ gap: 6 }}>
                  <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray }}>Until</Text>
                  <TimePicker label="Quiet hours end" value={quiet.end} onChange={(end) => onChangeQuiet({ ...quiet, end })} />
                </View>
              </View>
            ) : null}
          </View>

          <View style={[styles.card, { marginTop: 14, flexDirection: "row", gap: 12 }]}>
            <View style={{ marginTop: 2 }}>
              <Icon name="Info" size={18} color={color.gray} />
            </View>
            <Text
              style={{
                fontFamily: font.regular,
                fontSize: 13,
                color: color.gray,
                flex: 1,
                lineHeight: 19,
              }}
            >
              Reminders have Mark taken and Snooze buttons. Supplements due at the same time share one reminder.
              Turn &quot;Remind me again&quot; on or off for each medication from its Edit screen.
            </Text>
          </View>

        </ScrollView>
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
    marginTop: 24,
  },
});
