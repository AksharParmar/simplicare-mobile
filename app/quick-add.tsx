// Transparent '+' modal — manual add, as a floating bottom sheet.
import { BlurView } from "expo-blur";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  type TextInputInstance,
  useWindowDimensions,
  View,
} from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../lib/auth-context";
import { rescheduleAllReminders } from "../lib/notifications";
import { useStore } from "../lib/store";
import { DoseTimes } from "../src/components/feature/DoseTimes";
import { type Freq, FrequencyPicker } from "../src/components/feature/FrequencyPicker";
import { IntervalDaysField } from "../src/components/feature/IntervalDaysField";
import { KindPicker } from "../src/components/feature/KindPicker";
import {
  AsNeededPicker,
  CourseField,
  FollowUpToggle,
  WeekdayPicker,
  looksLikeCourse,
  Suggestion,
} from "../src/components/feature/ScheduleFields";
import { AnimatedModal, type CloseModal, SheetGrabber } from "../src/components/layout/AnimatedModal";
import { Button } from "../src/components/primitives/Button";
import { Field } from "../src/components/primitives/Field";
import { Icon } from "../src/components/primitives/Icon";
import { useFocusPref } from "../src/hooks/useFocusPref";
import { color, font, shadow } from "../src/theme/tokens";
import { defaultKindFor, type ItemKind } from "../src/utils/item-kind";
import { getFollowUpDefault, setFocus } from "../src/utils/profile-prefs";
import { haptic } from "../src/utils/haptics";
import { hasDuplicateTimes, nextOccurrenceISO, resizeTimesForFreq } from "../src/utils/time";

// Conditional fields fade in/out while the fields below glide to make room.
const layout = LinearTransition.springify().damping(24).stiffness(260);
const fieldIn = FadeIn.duration(200);
const fieldOut = FadeOut.duration(120);

export default function QuickAdd() {
  const insets = useSafeAreaInsets();
  const { height: windowH } = useWindowDimensions();
  const bottomGap = Math.max(insets.bottom, 12);
  // Keep the sheet clear of the status bar / Dynamic Island.
  const maxSheetH = windowH - insets.top - 12 - bottomGap;
  const { user } = useAuth();
  const store = useStore();
  const focus = useFocusPref();
  const [kind, setKind] = useState<ItemKind>(() => defaultKindFor(focus));
  const supplement = kind === "supplement";
  const [name, setName] = useState("");
  const [dose, setDose] = useState("");
  const [freq, setFreq] = useState<Freq>("once");
  const [customFreq, setCustomFreq] = useState("");
  const [intervalDays, setIntervalDays] = useState(2);
  const [times, setTimes] = useState<string[]>(["08:00"]);
  const [note, setNote] = useState("");
  const [asNeeded, setAsNeeded] = useState(false);
  const [endDate, setEndDate] = useState<string | undefined>();
  const [courseOpen, setCourseOpen] = useState(false);
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [followUp, setFollowUp] = useState(true);
  useEffect(() => {
    getFollowUpDefault().then(setFollowUp);
  }, []);
  const perDay = freq === "once" || freq === "twice" || freq === "thrice";
  // Suggestions are offered once per sheet and only ever applied on a tap.
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const dismiss = (id: string) => setDismissed((prev) => new Set(prev).add(id));
  const suggestCourse =
    !supplement && !asNeeded && !endDate && !courseOpen && !dismissed.has("course") && looksLikeCourse(name);
  const suggestBoth = focus === "supplements" && !supplement && !dismissed.has("both");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const nameRef = useRef<TextInputInstance>(null);
  const doseRef = useRef<TextInputInstance>(null);

  // Any edit clears a stale validation message.
  const edited = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setError(null);
  };

  const onChangeFreq = (f: Freq) => {
    setFreq(f);
    setTimes((prev) => resizeTimesForFreq(prev, f));
    setError(null);
  };

  const fail = (msg: string) => {
    haptic.error();
    setError(msg);
    // iOS ignores live regions; speak the error so VoiceOver users hear it.
    AccessibilityInfo.announceForAccessibility(msg);
  };

  const onSave = async (close: CloseModal) => {
    setError(null);
    if (!user) return fail("You must be signed in.");
    // Supplements can skip the amount ("Vitamin D3" is enough to remind on).
    if (!name.trim() || (!supplement && !dose.trim())) {
      // Bring the first empty field back into view.
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      (name.trim() ? doseRef : nameRef).current?.focus();
      return fail(supplement ? "Give the supplement a name." : "Name and dosage are required.");
    }
    if (!asNeeded) {
      if (freq === "custom" && !customFreq.trim()) return fail("Describe the custom frequency.");
      if (times.some((t) => nextOccurrenceISO(t) === null))
        return fail("Please set a valid time for each dose.");
      if (hasDuplicateTimes(times)) return fail("Two doses are set to the same time.");
    }
    const iso = nextOccurrenceISO(times[0])!;

    setSaving(true);
    try {
      const created = await store.meds.create({
        name: name.trim(),
        dosage: dose.trim(),
        frequency: asNeeded
          ? "prn"
          : freq === "custom"
            ? customFreq.trim()
            : freq === "everyX"
              ? `every:${intervalDays}`
              : freq,
        timeHHmm: times[0],
        times,
        timeOfDayISO: iso,
        note: note.trim() || undefined,
        kind,
        asNeeded,
        endDate: asNeeded ? undefined : endDate,
        weekdays: !asNeeded && perDay && weekdays.length ? weekdays : undefined,
        followUp: !asNeeded && !supplement && followUp,
      });
      await rescheduleAllReminders(await store.meds.list());
      haptic.success();
      setSaving(false);
      close();
    } catch (e) {
      const msg =
        e && typeof e === "object" && "message" in e
          ? String((e as { message: unknown }).message)
          : "Failed to save.";
      fail(msg);
      setSaving(false);
    }
  };

  return (
    <AnimatedModal variant="sheet" locked={saving}>
      {({ close, dragGesture }) => (
        // KAV lifts the sheet above the keyboard (both platforms draw
        // edge-to-edge, so the keyboard overlaps rather than resizing).
        <KeyboardAvoidingView
          behavior="padding"
          pointerEvents="box-none"
          style={styles.shrink}
        >
          <View
            style={[
              styles.card,
              shadow.glassLight,
              { marginBottom: bottomGap, maxHeight: maxSheetH },
            ]}
          >
            <BlurView intensity={80} tint="light" style={StyleSheet.absoluteFill} />
            <View style={[StyleSheet.absoluteFill, styles.cardFill]} />

            <GestureDetector gesture={dragGesture}>
              <View>
                <SheetGrabber />
                <View style={styles.cardHeader}>
                  <Text accessibilityRole="header" style={styles.title}>
                    {supplement ? "Add a supplement" : "Add a medication"}
                  </Text>
                  <Pressable
                    onPress={() => close()}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel="Close"
                  >
                    <Icon name="X" size={22} color={color.gray} />
                  </Pressable>
                </View>
              </View>
            </GestureDetector>

            <ScrollView
              ref={scrollRef}
              style={styles.body}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 12 }}
            >
              <View style={{ gap: 14 }}>
                <KindPicker
                  value={kind}
                  onChange={(k) => {
                    setKind(k);
                    setError(null);
                  }}
                />
                <Field
                  label={supplement ? "Supplement name" : "Medication name"}
                  value={name}
                  onChangeText={edited(setName)}
                  placeholder={supplement ? "e.g. Vitamin D3, Fish oil" : "e.g. Metformin"}
                  autoCapitalize="words"
                  autoCorrect={false}
                  inputRef={nameRef}
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => doseRef.current?.focus()}
                />
                <Field
                  label={supplement ? "Amount (optional)" : "Dosage"}
                  value={dose}
                  onChangeText={edited(setDose)}
                  placeholder={supplement ? "e.g. 2 softgels, 5 g" : "e.g. 500 mg, 1 tablet"}
                  autoCorrect={false}
                  inputRef={doseRef}
                  returnKeyType="done"
                />

                {suggestBoth ? (
                  <Suggestion
                    icon="SlidersHorizontal"
                    text="You're set up for supplements. Switch to Both so medications get their own labels and come first on Home?"
                    action="Switch to Both"
                    onAction={() => {
                      setFocus("both");
                      dismiss("both");
                    }}
                    onDismiss={() => dismiss("both")}
                  />
                ) : null}

                {suggestCourse ? (
                  <Suggestion
                    icon="Calendar"
                    text={`${name.trim()} is often taken for a set number of days. Add an end date so reminders stop when the course does?`}
                    action="Add an end date"
                    onAction={() => setCourseOpen(true)}
                    onDismiss={() => dismiss("course")}
                  />
                ) : null}

                <Animated.View layout={layout}>
                  <AsNeededPicker
                    value={asNeeded}
                    onChange={(v) => {
                      setAsNeeded(v);
                      setError(null);
                    }}
                  />
                </Animated.View>

                {asNeeded ? null : (
                <Animated.View layout={layout} entering={fieldIn} exiting={fieldOut} style={{ gap: 14 }}>
                <View>
                  <Text style={styles.label}>Frequency</Text>
                  <FrequencyPicker value={freq} onChange={onChangeFreq} />
                </View>

                {freq === "custom" ? (
                  <Animated.View entering={fieldIn} exiting={fieldOut} layout={layout}>
                    <Field
                      label="Custom frequency"
                      value={customFreq}
                      onChangeText={edited(setCustomFreq)}
                      placeholder="e.g. Every 8 hours"
                    />
                  </Animated.View>
                ) : null}

                {freq === "everyX" ? (
                  <Animated.View entering={fieldIn} exiting={fieldOut} layout={layout}>
                    <IntervalDaysField value={intervalDays} onChange={edited(setIntervalDays)} />
                  </Animated.View>
                ) : null}

                <Animated.View layout={layout}>
                  <Text style={styles.label}>{times.length > 1 ? "Times" : "Time"}</Text>
                  <DoseTimes freq={freq} times={times} onChange={edited(setTimes)} />
                </Animated.View>

                {perDay ? (
                  <Animated.View layout={layout} entering={fieldIn} exiting={fieldOut}>
                    <WeekdayPicker value={weekdays} onChange={setWeekdays} />
                  </Animated.View>
                ) : null}

                <Animated.View layout={layout}>
                  <CourseField
                    endDate={endDate}
                    onChange={setEndDate}
                    open={courseOpen}
                    onOpen={() => setCourseOpen(true)}
                  />
                </Animated.View>

                {supplement ? null : (
                  <Animated.View layout={layout} entering={fieldIn} exiting={fieldOut}>
                    <FollowUpToggle value={followUp} onChange={setFollowUp} />
                  </Animated.View>
                )}
                </Animated.View>
                )}

                <Animated.View layout={layout}>
                  <Field
                    label="Special instructions"
                    value={note}
                    onChangeText={edited(setNote)}
                    placeholder={supplement ? "e.g. With breakfast" : "e.g. Take with food, avoid alcohol"}
                    multiline
                    autoCapitalize="sentences"
                  />
                </Animated.View>
              </View>
            </ScrollView>

            {/* Pinned under the scrolling fields so the primary action is
                always on screen, however long the form gets. */}
            <View style={styles.footer}>
              {error ? (
                <Animated.Text
                  entering={fieldIn}
                  exiting={fieldOut}
                  accessibilityLiveRegion="polite"
                  accessibilityRole="alert"
                  style={styles.error}
                >
                  {error}
                </Animated.Text>
              ) : null}
              <Button onPress={() => onSave(close)} loading={saving} haptic={null}>
                {supplement ? "Add supplement" : "Add medication"}
              </Button>
            </View>
          </View>
        </KeyboardAvoidingView>
      )}
    </AnimatedModal>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  card: {
    flexShrink: 1,
    marginHorizontal: 10,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.85)",
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: 22,
    overflow: "hidden",
  },
  cardFill: {
    backgroundColor: "rgba(255,255,255,0.88)",
    borderRadius: 30,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  title: {
    fontFamily: font.serif,
    fontSize: 26,
    color: color.ink,
  },
  label: {
    fontFamily: font.regular,
    fontSize: 13,
    color: color.gray,
    marginBottom: 7,
  },
  // Takes only the height its fields need, shrinking (and scrolling) when
  // the sheet would otherwise outgrow the screen.
  body: { flexGrow: 0, flexShrink: 1 },
  footer: { gap: 10, paddingTop: 10 },
  error: { fontFamily: font.regular, fontSize: 13, color: color.danger },
});
