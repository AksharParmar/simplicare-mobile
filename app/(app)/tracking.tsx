// "What you track": the user's focus (supplements / medications / both).
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { endDateForDays, toMedication } from "../../lib/api/medications";
import { useStore } from "../../lib/store";
import type { CreateMedInput } from "../../lib/store/types";
import { FocusPicker } from "../../src/components/feature/FocusPicker";
import { useToast } from "../../src/components/feature/Toast";
import { LightBackground } from "../../src/components/layout/LightBackground";
import { NavHeader } from "../../src/components/layout/NavHeader";
import { Button } from "../../src/components/primitives/Button";
import { Icon } from "../../src/components/primitives/Icon";
import { useFocusPref } from "../../src/hooks/useFocusPref";
import { color, font } from "../../src/theme/tokens";
import { type Focus, setFocus } from "../../src/utils/profile-prefs";
import { nextOccurrenceISO } from "../../src/utils/time";

// Dev builds only: a mixed set of items to try every schedule without typing them in.
// Tagged by note so they can be cleared again; reminders are off for them.
const SAMPLE_NOTE = "Sample item";
const SAMPLES: Omit<CreateMedInput, "timeOfDayISO" | "timeHHmm" | "note" | "notify">[] = [
  { name: "Metformin", dosage: "500 mg", frequency: "twice", times: ["08:00", "20:00"], kind: "medication", followUp: true },
  { name: "Lisinopril", dosage: "10 mg", frequency: "once", times: ["08:30"], kind: "medication" },
  {
    name: "Amoxicillin",
    dosage: "500 mg",
    frequency: "thrice",
    times: ["08:00", "14:00", "20:00"],
    kind: "medication",
    endDate: endDateForDays(7),
  },
  { name: "Methotrexate", dosage: "15 mg", frequency: "once", times: ["09:00"], kind: "medication", weekdays: [1] },
  { name: "Ibuprofen", dosage: "200 mg", frequency: "prn", times: ["08:00"], kind: "medication", asNeeded: true },
  { name: "Vitamin D3", dosage: "2000 IU", frequency: "once", times: ["08:00"], kind: "supplement" },
  { name: "Fish oil", dosage: "2 softgels", frequency: "once", times: ["08:00"], kind: "supplement" },
  { name: "Creatine", dosage: "5 g", frequency: "once", times: ["13:00"], kind: "supplement" },
  { name: "Magnesium", dosage: "", frequency: "once", times: ["21:30"], kind: "supplement" },
];

export default function TrackingScreen() {
  const router = useRouter();
  const store = useStore();
  const toast = useToast();
  const focus = useFocusPref();
  const [medCount, setMedCount] = useState(0);
  const [sampleCount, setSampleCount] = useState(0);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const all = await store.meds.list();
    setMedCount(all.filter((m) => toMedication(m, false).kind === "medication").length);
    setSampleCount(all.filter((m) => m.note === SAMPLE_NOTE).length);
  }, [store]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onChange = (next: Focus) => {
    setFocus(next);
  };

  const onAddSamples = async () => {
    setBusy(true);
    try {
      for (const s of SAMPLES) {
        const times = s.times ?? ["08:00"];
        await store.meds.create({
          ...s,
          timeHHmm: times[0],
          timeOfDayISO: nextOccurrenceISO(times[0])!,
          note: SAMPLE_NOTE,
          notify: false,
        });
      }
      toast("info", "Added 5 medications and 4 supplements.");
      await load();
    } catch {
      toast("error", "Couldn't add sample items.");
    } finally {
      setBusy(false);
    }
  };

  const onClearSamples = async () => {
    setBusy(true);
    try {
      const all = await store.meds.list();
      for (const m of all.filter((x) => x.note === SAMPLE_NOTE)) await store.meds.remove(m.id);
      toast("info", "Sample items removed.");
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 56 }}
          showsVerticalScrollIndicator={false}
        >
          <NavHeader title="What you track" onBack={() => router.back()} />

          <Text style={styles.heading}>What are you{"\n"}keeping track of?</Text>
          <Text style={styles.sub}>
            This sets the wording, what new items start as, and how Home is laid out. Each item still
            behaves by its own type.
          </Text>

          <View style={{ marginTop: 22 }}>
            <FocusPicker value={focus} onChange={onChange} />
          </View>

          {focus === "supplements" && medCount > 0 ? (
            <Animated.View entering={FadeIn.duration(220)} style={[styles.card, styles.note]}>
              <Icon name="Bell" size={18} color={color.teal} />
              <Text style={styles.noteText}>
                Your {medCount} medication{medCount === 1 ? "" : "s"} keep{medCount === 1 ? "s" : ""} their
                timed reminders and overdue alerts.
              </Text>
            </Animated.View>
          ) : null}

          <View style={[styles.card, styles.note]}>
            <Icon name="Info" size={18} color={color.gray} />
            <Text style={styles.noteText}>
              Switching never deletes, hides or reschedules anything. You can change an item&apos;s type from
              its Edit screen.
            </Text>
          </View>

          {/* Dev builds only: quick test data for the personalization features. */}
          {__DEV__ ? (
          <>
          <Text style={styles.section}>Developer</Text>
          <View style={[styles.card, { marginTop: 0, gap: 12 }]}>
            <Text style={styles.noteText}>
              Load a mix to try everything: daily medications, a 7-day course, a Monday-only dose, an
              as-needed item and supplements. Sample items don&apos;t send reminders.
            </Text>
            {sampleCount > 0 ? (
              <Button variant="ghost" onPress={onClearSamples} loading={busy}>
                Remove {sampleCount} sample items
              </Button>
            ) : (
              <Button onPress={onAddSamples} loading={busy}>
                Add sample items
              </Button>
            )}
          </View>
          </>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </LightBackground>
  );
}

const styles = StyleSheet.create({
  heading: { fontFamily: font.serif, fontSize: 34, color: color.ink, marginTop: 8, lineHeight: 38 },
  sub: { fontFamily: font.regular, fontSize: 15, color: color.gray, marginTop: 8, lineHeight: 21 },
  section: {
    fontFamily: font.medium,
    fontSize: 11,
    letterSpacing: 1,
    textTransform: "uppercase",
    color: color.gray,
    marginTop: 28,
    marginBottom: 8,
  },
  card: {
    backgroundColor: color.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: color.hairline,
    padding: 16,
    marginTop: 14,
  },
  note: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  noteText: { fontFamily: font.regular, fontSize: 13, color: color.gray, flex: 1, lineHeight: 19 },
});
