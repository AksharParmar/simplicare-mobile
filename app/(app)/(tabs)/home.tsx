// Home: today's doses + the 'This week' adherence strip.
import dayjs, { type Dayjs } from "dayjs";
import { useFocusEffect, useRouter, useScrollToTop } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../../lib/auth-context";
import { cancelFollowUp } from "../../../lib/notifications";
import { useStore } from "../../../lib/store";
import {
  type Dose,
  earliestCreatedDay,
  expandDosesForDate,
  indexTaken,
  courseProgress,
  type Medication,
  outcomeOf,
  sortByTime,
  type TakenIndex,
  tallyDay,
  toMedication,
} from "../../../lib/api/medications";
import { AdherenceStrip, type DayState } from "../../../src/components/feature/AdherenceStrip";
import { MedRow } from "../../../src/components/feature/MedRow";
import { AllDoneCard, NextDoseCard } from "../../../src/components/feature/NextDoseCard";
import { TzBanner } from "../../../src/components/feature/TzBanner";
import { LightBackground } from "../../../src/components/layout/LightBackground";
import { Button } from "../../../src/components/primitives/Button";
import { Icon } from "../../../src/components/primitives/Icon";
import { SectionLabel } from "../../../src/components/primitives/SectionLabel";
import { Wordmark } from "../../../src/components/primitives/Wordmark";
import { useFocusPref } from "../../../src/hooks/useFocusPref";
import { usePressScale } from "../../../src/hooks/usePressScale";
import { useProfilePhoto } from "../../../src/hooks/useProfilePhoto";
import { pressScale } from "../../../src/theme/motion";
import { color, font } from "../../../src/theme/tokens";
import { haptic } from "../../../src/utils/haptics";
import { focusCopy } from "../../../src/utils/item-kind";
import { type BucketKey, bucketIcon, formatHHmmTo12h, greetingFor, todayLabel } from "../../../src/utils/time";

const GROUPS: BucketKey[] = ["Morning", "Afternoon", "Evening", "Night"];

// First paint only: sections rise in, a beat apart. There are deliberately no
// layout transitions on this list: when a med is deleted, springy layout
// glides left sections and cards overlapping for a moment while they settled.
// Entering animations default to ReduceMotion.System, so they're skipped when
// the OS Reduce Motion setting is on.
const rise = (i: number) => FadeInDown.duration(380).delay(i * 70);

// How far back the streak looks. Never further than the first med's creation.
const STREAK_LOOKBACK_DAYS = 90;

// Everything in the week strip and streak except today, which is derived
// live from today's doses so checking the last one updates both at once.
type History = {
  // Sunday-first; today's slot holds "today" as a placeholder.
  states: DayState[];
  todayIdx: number;
  // Consecutive fully-taken days ending yesterday. Days with nothing
  // scheduled are skipped (they neither extend nor break the run).
  runBeforeToday: number;
};

function buildHistory(meds: Medication[], index: TakenIndex, from: Dayjs): History {
  const today = dayjs().startOf("day");
  const start = today.startOf("week");
  const todayIdx = today.diff(start, "day");
  const states: DayState[] = [];
  for (let i = 0; i < 7; i++) {
    const date = start.add(i, "day");
    if (i === todayIdx) states.push("today");
    else if (i > todayIdx) states.push("upcoming");
    else states.push(outcomeOf(tallyDay(meds, date, index)));
  }
  let run = 0;
  for (let d = today.subtract(1, "day"); !d.isBefore(from, "day"); d = d.subtract(1, "day")) {
    const outcome = outcomeOf(tallyDay(meds, d, index));
    if (outcome === "missed") break;
    if (outcome === "taken") run += 1;
  }
  return { states, todayIdx, runBeforeToday: run };
}

export default function HomeScreen() {
  const { user } = useAuth();
  const store = useStore();
  const router = useRouter();
  const focus = useFocusPref();
  const copy = focusCopy(focus);
  const [doses, setDoses] = useState<(Dose & { taken: boolean })[]>([]);
  // `loaded` gates the first paint (so the empty state never flashes before
  // data arrives); `refreshing` is only for a user's pull, so background
  // focus refreshes don't spin the pull-to-refresh indicator every time.
  const [loaded, setLoaded] = useState(false);
  // As-needed items aren't scheduled, so they sit apart with today's log.
  const [streakScope, setStreakScope] = useState<"all" | "medications">("all");
  const [prn, setPrn] = useState<{ med: Medication; logged: string[] }[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Re-tapping the Home tab scrolls back to the top.
  useScrollToTop(scrollRef);
  const avatarPress = usePressScale(pressScale.icon);
  const [history, setHistory] = useState<History>({
    states: ["upcoming", "upcoming", "upcoming", "upcoming", "upcoming", "upcoming", "upcoming"],
    todayIdx: dayjs().day(),
    runBeforeToday: 0,
  });
  // Ticks each minute so the next-dose card notices when its time passes.
  const [nowHHmm, setNowHHmm] = useState(() => dayjs().format("HH:mm"));
  useEffect(() => {
    const id = setInterval(() => setNowHHmm(dayjs().format("HH:mm")), 60_000);
    return () => clearInterval(id);
  }, []);

  const todayYMD = dayjs().format("YYYY-MM-DD");
  const { uri: photoUri, refresh: refreshPhoto } = useProfilePhoto();

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const docs = await store.meds.list();
      const meds = sortByTime(docs.map((d) => toMedication(d, false)));
      // One fetch covers today, this week and the streak lookback — but never
      // reaches before the first med existed (those days are neutral anyway).
      const today = dayjs().startOf("day");
      let from = today.subtract(STREAK_LOOKBACK_DAYS, "day");
      const earliest = earliestCreatedDay(meds);
      if (earliest && earliest.isAfter(from)) from = earliest;
      const weekStart = today.startOf("week");
      if (weekStart.isBefore(from)) from = weekStart;
      const window = await store.adherence.listForWindow(from.format("YYYY-MM-DD"), todayYMD);
      // Per-dose taken state, keyed `${medId}@${time}` (matches Dose.key).
      const takenSet = new Set(
        window
          .filter((a) => a.taken && a.date === todayYMD)
          .map((a) => `${a.medId}@${a.time ?? ""}`)
      );
      // Only meds whose interval lands on today (daily meds always qualify).
      const allDoses = expandDosesForDate(meds, today).map((d) => ({
        ...d,
        taken: takenSet.has(d.key),
      }));
      setDoses(allDoses);
      setPrn(
        meds
          .filter((m) => m.asNeeded)
          .map((m) => ({
            med: m,
            logged: window
              .filter((a) => a.taken && a.medId === m.id && a.date === todayYMD && a.time)
              .map((a) => a.time as string)
              .sort(),
          }))
      );
      // With both kinds, the streak and week strip follow medications only, so
      // a skipped supplement never breaks a medication streak.
      const hasMeds = meds.some((m) => m.kind === "medication");
      const hasSupps = meds.some((m) => m.kind === "supplement");
      const streakMeds = hasMeds && hasSupps ? meds.filter((m) => m.kind === "medication") : meds;
      setStreakScope(hasMeds && hasSupps ? "medications" : "all");
      setHistory(buildHistory(streakMeds, indexTaken(window), from));
    } finally {
      setLoaded(true);
    }
  }, [user, store, todayYMD]);

  const onPullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  useEffect(() => {
    load();
  }, [load]);
  useFocusEffect(useCallback(() => {
    load();
    refreshPhoto();
  }, [load, refreshPhoto]));

  const totalTaken = useMemo(() => doses.filter((d) => d.taken).length, [doses]);
  const next = useMemo(() => doses.find((d) => !d.taken), [doses]);
  // Today counts (strip + streak) once every dose in scope is taken.
  const scoped = streakScope === "medications" ? doses.filter((d) => d.med.kind === "medication") : doses;
  const todayDone = scoped.length > 0 && scoped.every((d) => d.taken);
  const weekStates = useMemo(
    () =>
      history.states.map((s, i): DayState =>
        i === history.todayIdx ? (todayDone ? "taken" : "today") : s
      ),
    [history, todayDone]
  );
  const streak = history.runBeforeToday + (todayDone ? 1 : 0);

  const onToggle = async (dose: Dose & { taken: boolean }) => {
    if (!user) return;
    const idx = doses.findIndex((d) => d.key === dose.key);
    if (idx < 0) return;
    const nextTaken = !dose.taken;
    const updated = [...doses];
    updated[idx] = { ...dose, taken: nextTaken };
    setDoses(updated);

    try {
      await store.adherence.setTaken({
        medId: dose.med.id,
        date: todayYMD,
        time: dose.timeHHmm,
        taken: nextTaken,
      });
      if (nextTaken) cancelFollowUp(dose.med.id, todayYMD, dose.timeHHmm);
    } catch {
      const reverted = [...doses];
      reverted[idx] = dose;
      setDoses(reverted);
    }
  };

  // Several supplements at one time of day can be checked off together.
  const onMarkAll = async (group: (Dose & { taken: boolean })[]) => {
    if (!user) return;
    const keys = new Set(group.map((d) => d.key));
    haptic.success();
    setDoses((prev) => prev.map((d) => (keys.has(d.key) ? { ...d, taken: true } : d)));
    try {
      for (const d of group) {
        await store.adherence.setTaken({ medId: d.med.id, date: todayYMD, time: d.timeHHmm, taken: true });
      }
    } catch {
      load();
    }
  };

  // Logging an as-needed dose records the time it was taken. Nothing more:
  // the app never says when another dose is OK.
  const onLog = async (med: Medication) => {
    if (!user) return;
    const time = dayjs().format("HH:mm");
    haptic.success();
    setPrn((prev) =>
      prev.map((p) => (p.med.id === med.id ? { ...p, logged: [...new Set([...p.logged, time])].sort() } : p))
    );
    try {
      await store.adherence.setTaken({ medId: med.id, date: todayYMD, time, taken: true });
    } catch {
      load();
    }
  };

  // Labels only earn their space when the day mixes both kinds.
  const mixed = useMemo(
    () => doses.some((d) => d.med.kind === "supplement") && doses.some((d) => d.med.kind === "medication"),
    [doses]
  );

  const percent = useMemo(() => {
    if (!doses.length) return 0;
    return Math.round((totalTaken / doses.length) * 100);
  }, [totalTaken, doses.length]);

  return (
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 110 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onPullRefresh} tintColor={color.teal} />
          }
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              paddingTop: 4,
              paddingBottom: 18,
            }}
          >
            <Wordmark size={20} />
            <Animated.View style={avatarPress.style}>
              <Pressable
                onPress={() => router.push("/(app)/profile" as never)}
                onPressIn={avatarPress.onPressIn}
                onPressOut={avatarPress.onPressOut}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Your profile"
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: color.pale,
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                }}
              >
                {photoUri ? (
                  <Image source={{ uri: photoUri }} style={{ width: 38, height: 38 }} />
                ) : (
                  <Icon name="User" size={18} color={color.forest} />
                )}
              </Pressable>
            </Animated.View>
          </View>

          <Animated.View entering={rise(0)}>
            {/* Already display-size; capped so a long name doesn't break mid-word. */}
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={1.3}
              style={{
                fontFamily: font.serif,
                fontSize: 56,
                color: color.ink,
                lineHeight: 60,
                letterSpacing: -0.5,
              }}
            >
              {greetingFor((user?.name ?? "").trim().split(/\s+/)[0] || null)}
            </Text>
            <Text
              style={{
                fontFamily: font.regular,
                fontSize: 13,
                color: color.gray,
                marginTop: 8,
              }}
            >
              {loaded
                ? `${todayLabel()} · ${totalTaken} of ${doses.length} taken`
                : todayLabel()}
            </Text>
          </Animated.View>

          <TzBanner />

          {/* Nothing below renders until the first load lands, so the empty
              state can't flash on launch and the sections rise in together. */}
          {!loaded ? null : (
            <>
              {doses.length > 0 || streak > 0 ? (
                <Animated.View entering={rise(1)}>
                  <AdherenceStrip
                    percent={percent}
                    streakDays={streak}
                    streakNoun={streakScope === "medications" ? "medication" : undefined}
                    weekStates={weekStates}
                    todayIdx={history.todayIdx}
                    onPress={() => router.push("/(app)/calendar" as never)}
                  />
                </Animated.View>
              ) : null}

              {/* Swaps fade in without an exit animation: an exiting card
                  lingers as a ghost over whatever reflows into its place. */}
              {next ? (
                <Animated.View key={next.key} entering={FadeIn.duration(260)}>
                  <NextDoseCard
                    name={next.med.name}
                    dose={next.med.dose}
                    time={next.timeLabel}
                    overdue={next.timeHHmm < nowHHmm}
                    gentle={next.med.kind === "supplement"}
                    onOpen={() => router.push(`/(app)/medication/${next.med.id}` as never)}
                    onTake={() => onToggle(next)}
                  />
                </Animated.View>
              ) : doses.length > 0 ? (
                <Animated.View key="all-done" entering={FadeInDown.duration(320)}>
                  <AllDoneCard count={doses.length} />
                </Animated.View>
              ) : null}
            </>
          )}

          {!loaded ? null : doses.length === 0 && prn.length === 0 ? (
            <Animated.View entering={rise(1)}>
              <EmptyState
                title={copy.emptyTitle}
                body={copy.emptyBody}
                addLabel={copy.addCta}
                onAdd={() => router.push("/quick-add" as never)}
                onScan={() => router.push("/(app)/scan" as never)}
              />
            </Animated.View>
          ) : (
            GROUPS.map((g, gi) => {
              const items = doses.filter((d) => d.group === g);
              if (!items.length) return null;
              // A single item needs no time-of-day header.
              const solo = doses.length === 1;
              // Medications lead each time of day; supplements follow.
              if (mixed) items.sort((a, b) => (a.med.kind === b.med.kind ? 0 : a.med.kind === "medication" ? -1 : 1));
              const openSupps = items.filter((d) => d.med.kind === "supplement" && !d.taken);
              return (
                <Animated.View key={g} entering={rise(gi + 2)}>
                  {solo ? <View style={{ height: 20 }} /> : (
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                    <SectionLabel
                      leftIcon={<Icon name={bucketIcon(g)} size={13} color={color.gray} strokeWidth={1.8} />}
                      style={{ paddingTop: 20 }}
                    >
                      {g}
                    </SectionLabel>
                    {openSupps.length > 1 ? (
                      <Pressable
                        onPress={() => onMarkAll(openSupps)}
                        hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                        accessibilityRole="button"
                        accessibilityLabel={`Mark all ${openSupps.length} ${g.toLowerCase()} supplements taken`}
                        style={styles.markAll}
                      >
                        <Icon name="Check" size={12} color={color.honey} strokeWidth={2.4} />
                        <Text style={styles.markAllText}>Mark all {openSupps.length}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  )}
                  <View style={[styles.card, { paddingHorizontal: 16 }]}>
                    {items.map((d, i) => (
                      <MedRow
                        key={d.key}
                        name={d.med.name}
                        timeLabel={d.timeLabel}
                        dose={d.med.dose}
                        taken={d.taken}
                        first={i === 0}
                        kind={mixed ? d.med.kind : undefined}
                        extra={(() => {
                          const c = courseProgress(d.med);
                          return c ? `Day ${c.day} of ${c.total}` : undefined;
                        })()}
                        onToggle={() => onToggle(d)}
                        onOpen={() => router.push(`/(app)/medication/${d.med.id}` as never)}
                      />
                    ))}
                  </View>
                </Animated.View>
              );
            })
          )}
          {loaded && prn.length > 0 ? (
            <Animated.View entering={rise(6)}>
              <SectionLabel
                leftIcon={<Icon name="Plus" size={13} color={color.gray} strokeWidth={1.8} />}
                style={{ paddingTop: 20 }}
              >
                As needed
              </SectionLabel>
              <View style={[styles.card, { paddingHorizontal: 16 }]}>
                {prn.map(({ med, logged }, i) => (
                  <View key={med.id} style={[styles.prnRow, i > 0 && styles.prnDivider]}>
                    <Pressable
                      onPress={() => router.push(`/(app)/medication/${med.id}` as never)}
                      accessibilityRole="button"
                      accessibilityLabel={`${med.name}${med.kind === "supplement" ? ", supplement" : ""}, as needed, ${
                        logged.length
                          ? `logged at ${logged.map(formatHHmmTo12h).join(", ")}`
                          : `${med.dose ? `${med.dose}, ` : ""}not taken today`
                      }`}
                      accessibilityHint="Opens details"
                      style={{ flex: 1, gap: 2 }}
                    >
                      <Text style={{ fontFamily: font.medium, fontSize: 16, color: color.ink }} numberOfLines={2}>
                        {med.name}
                      </Text>
                      <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray }}>
                        {logged.length
                          ? `Logged ${logged.map(formatHHmmTo12h).join(", ")}`
                          : `${med.dose ? `${med.dose} · ` : ""}Not taken today`}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => onLog(med)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Log a dose of ${med.name} now`}
                      style={styles.logBtn}
                    >
                      <Text style={styles.logText}>Log now</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            </Animated.View>
          ) : null}

        </ScrollView>
      </SafeAreaView>
    </LightBackground>
  );
}

function EmptyState({
  title,
  body,
  addLabel,
  onAdd,
  onScan,
}: {
  title: string;
  body: string;
  addLabel: string;
  onAdd: () => void;
  onScan: () => void;
}) {
  return (
    <View style={{ alignItems: "center", paddingTop: 56, paddingHorizontal: 16 }}>
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          backgroundColor: color.pale,
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 18,
        }}
      >
        <Icon name="Pill" size={30} color={color.teal} strokeWidth={1.8} />
      </View>
      <Text
        style={{
          fontFamily: font.serif,
          fontSize: 32,
          color: color.ink,
          textAlign: "center",
          lineHeight: 36,
        }}
      >
        {title}
      </Text>
      <Text
        style={{
          fontFamily: font.regular,
          fontSize: 15,
          color: color.gray,
          textAlign: "center",
          marginTop: 12,
          maxWidth: 280,
          lineHeight: 22,
        }}
      >
        {body}
      </Text>
      <Button
        onPress={onAdd}
        leftIcon={<Icon name="Plus" size={18} color="#fff" />}
        style={{ marginTop: 24, minWidth: 240 }}
        fullWidth={false}
      >
        {addLabel}
      </Button>
      <Button
        variant="ghost"
        onPress={onScan}
        leftIcon={<Icon name="Camera" size={18} color={color.teal} />}
        style={{ marginTop: 10, minWidth: 240 }}
        fullWidth={false}
      >
        Scan a label
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  markAll: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: color.honeyPale,
  },
  prnRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13 },
  prnDivider: { borderTopWidth: 1, borderTopColor: "rgba(0,0,0,0.06)" },
  logBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.teal,
  },
  logText: { fontFamily: font.medium, fontSize: 13, color: color.teal },
  markAllText: { fontFamily: font.medium, fontSize: 12, color: color.honey },
  card: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.hairline,
    borderRadius: 22,
    shadowColor: color.forest,
    shadowOpacity: 0.04,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
});
