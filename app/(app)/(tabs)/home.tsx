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
import { useStore } from "../../../lib/store";
import {
  type Dose,
  earliestCreatedDay,
  expandDosesForDate,
  indexTaken,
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
import { LightBackground } from "../../../src/components/layout/LightBackground";
import { Button } from "../../../src/components/primitives/Button";
import { Icon } from "../../../src/components/primitives/Icon";
import { SectionLabel } from "../../../src/components/primitives/SectionLabel";
import { Wordmark } from "../../../src/components/primitives/Wordmark";
import { usePressScale } from "../../../src/hooks/usePressScale";
import { useProfilePhoto } from "../../../src/hooks/useProfilePhoto";
import { pressScale } from "../../../src/theme/motion";
import { color, font } from "../../../src/theme/tokens";
import { type BucketKey, bucketIcon, greetingFor, todayLabel } from "../../../src/utils/time";

const GROUPS: BucketKey[] = ["Morning", "Afternoon", "Evening", "Night"];

// First paint only: sections rise in, a beat apart. There are deliberately no
// layout transitions on this list: when a med is deleted, springy layout
// glides left sections and cards overlapping for a moment while they settled.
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
  const [doses, setDoses] = useState<(Dose & { taken: boolean })[]>([]);
  // `loaded` gates the first paint (so the empty state never flashes before
  // data arrives); `refreshing` is only for a user's pull, so background
  // focus refreshes don't spin the pull-to-refresh indicator every time.
  const [loaded, setLoaded] = useState(false);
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
      setHistory(buildHistory(meds, indexTaken(window), from));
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
  // Today counts (strip + streak) once every dose scheduled today is taken.
  const todayDone = doses.length > 0 && totalTaken === doses.length;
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
    } catch {
      const reverted = [...doses];
      reverted[idx] = dose;
      setDoses(reverted);
    }
  };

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
            <Text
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

          {/* Nothing below renders until the first load lands, so the empty
              state can't flash on launch and the sections rise in together. */}
          {!loaded ? null : (
            <>
              {doses.length > 0 || streak > 0 ? (
                <Animated.View entering={rise(1)}>
                  <AdherenceStrip
                    percent={percent}
                    streakDays={streak}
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

          {!loaded ? null : doses.length === 0 ? (
            <Animated.View entering={rise(1)}>
              <EmptyState
                onAdd={() => router.push("/quick-add" as never)}
                onScan={() => router.push("/(app)/scan" as never)}
              />
            </Animated.View>
          ) : (
            GROUPS.map((g, gi) => {
              const items = doses.filter((d) => d.group === g);
              if (!items.length) return null;
              return (
                <Animated.View key={g} entering={rise(gi + 2)}>
                  <SectionLabel
                    leftIcon={<Icon name={bucketIcon(g)} size={13} color={color.gray} strokeWidth={1.8} />}
                    style={{ paddingTop: 20 }}
                  >
                    {g}
                  </SectionLabel>
                  <View style={[styles.card, { paddingHorizontal: 16 }]}>
                    {items.map((d, i) => (
                      <MedRow
                        key={d.key}
                        name={d.med.name}
                        timeLabel={d.timeLabel}
                        dose={d.med.dose}
                        taken={d.taken}
                        first={i === 0}
                        onToggle={() => onToggle(d)}
                        onOpen={() => router.push(`/(app)/medication/${d.med.id}` as never)}
                      />
                    ))}
                  </View>
                </Animated.View>
              );
            })
          )}
        </ScrollView>
      </SafeAreaView>
    </LightBackground>
  );
}

function EmptyState({ onAdd, onScan }: { onAdd: () => void; onScan: () => void }) {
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
        Nothing scheduled{"\n"}yet.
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
        Add your first medication and we&apos;ll remind you when it&apos;s time.
      </Text>
      <Button
        onPress={onAdd}
        leftIcon={<Icon name="Plus" size={18} color="#fff" />}
        style={{ marginTop: 24, minWidth: 240 }}
        fullWidth={false}
      >
        Add medication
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
