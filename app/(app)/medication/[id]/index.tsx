// Medication detail view.
import dayjs from "dayjs";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
} from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import {
  indexTaken,
  type Medication,
  outcomeOf,
  type TakenIndex,
  tallyDay,
  toMedication,
} from "../../../../lib/api/medications";
import { useStore } from "../../../../lib/store";
import { LightBackground } from "../../../../src/components/layout/LightBackground";
import { NavHeader } from "../../../../src/components/layout/NavHeader";
import { Icon } from "../../../../src/components/primitives/Icon";
import { Pill } from "../../../../src/components/primitives/Pill";
import { SectionLabel } from "../../../../src/components/primitives/SectionLabel";
import { Skeleton } from "../../../../src/components/primitives/Skeleton";
import { usePressScale } from "../../../../src/hooks/usePressScale";
import { pressScale, spring } from "../../../../src/theme/motion";
import { color, font } from "../../../../src/theme/tokens";
import { haptic } from "../../../../src/utils/haptics";
import { formatHHmmTo12h } from "../../../../src/utils/time";

// "none" = nothing scheduled that day (before the med existed, or an interval
// off day); "future" also covers today while doses are still pending.
type DayMark = "taken" | "missed" | "future" | "none";

const MARK_WORDS: Record<DayMark, string> = {
  taken: "taken",
  missed: "missed",
  future: "not yet",
  none: "nothing scheduled",
};

const WEEK_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

const GRAPH_H = 56;

// One bar: grows up from nothing on first show, a beat after its left
// neighbour, and glides to a new height if the week's data changes.
function Bar({ mark, index }: { mark: DayMark; index: number }) {
  const target = mark === "taken" ? 1 : mark === "none" ? 0.1 : 0.42;
  const h = useSharedValue(0);
  useEffect(() => {
    h.set(withDelay(index * 45, withSpring(target, spring.snappy)));
  }, [target, index, h]);
  const style = useAnimatedStyle(() => ({ height: Math.max(0, h.get()) * GRAPH_H }));
  return (
    <Animated.View
      style={[
        {
          flex: 1,
          borderRadius: 6,
          backgroundColor:
            mark === "taken"
              ? color.teal
              : mark === "missed"
                ? "rgba(0,0,0,0.08)"
                : "rgba(0,0,0,0.03)",
        },
        style,
      ]}
    />
  );
}

function MiniGraph({ days }: { days: DayMark[] }) {
  const summary = days
    .map((d, i) => `${dayjs().day(i).format("dddd")}: ${MARK_WORDS[d]}`)
    .join(", ");
  return (
    <View
      style={{ flexDirection: "row", gap: 8, alignItems: "flex-end", height: GRAPH_H }}
      accessible
      accessibilityLabel={summary}
    >
      {days.map((d, i) => (
        <Bar key={i} mark={d} index={i} />
      ))}
    </View>
  );
}

// Cold-load placeholder in the shape of the screen below.
function DetailSkeleton() {
  return (
    <View style={{ paddingHorizontal: 24, paddingTop: 60, gap: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Skeleton width={52} height={52} radius={15} />
        <Skeleton width="60%" height={34} radius={10} />
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Skeleton width={80} height={30} radius={999} />
        <Skeleton width={70} height={30} radius={999} />
        <Skeleton width={90} height={30} radius={999} />
      </View>
      <Skeleton height={150} radius={22} style={{ marginTop: 6 }} />
    </View>
  );
}

type Week = { marks: DayMark[]; percent: number | null; todayIdx: number };

// Build this medication's taken/missed marks for the current week (Sunday-first,
// matching the home strip and adherence calendar), using the same per-day rule
// as those screens. Days before the med existed, interval off days and future
// days are neutral. The percentage is doses taken / doses scheduled so far this
// week (today included), or null when nothing has been scheduled yet.
function buildWeek(med: Medication, index: TakenIndex): Week {
  const start = dayjs().startOf("week");
  const todayIdx = dayjs().diff(start, "day");
  const marks: DayMark[] = [];
  let scheduled = 0;
  let taken = 0;
  for (let i = 0; i < 7; i++) {
    if (i > todayIdx) {
      marks.push("future");
      continue;
    }
    const tally = tallyDay([med], start.add(i, "day"), index);
    scheduled += tally.scheduled;
    taken += Math.min(tally.taken, tally.scheduled);
    const outcome = outcomeOf(tally);
    marks.push(i === todayIdx && outcome === "missed" ? "future" : outcome);
  }
  const percent = scheduled ? Math.round((taken / scheduled) * 100) : null;
  return { marks, percent, todayIdx };
}

export default function MedicationDetail() {
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const store = useStore();
  const insets = useSafeAreaInsets();
  const editPress = usePressScale(pressScale.icon);
  // Only the first (cold) load shows a placeholder; refreshes on focus (e.g.
  // back from Edit) update the content in place instead of blanking it.
  const [med, setMed] = useState<Medication | null>(null);
  const [week, setWeek] = useState<Week>({
    marks: ["future", "future", "future", "future", "future", "future", "future"],
    percent: null,
    todayIdx: dayjs().day(),
  });

  const load = useCallback(async () => {
    if (!params.id) return;
    const doc = await store.meds.get(params.id);
    const start = dayjs().startOf("week");
    const from = start.format("YYYY-MM-DD");
    const to = start.add(6, "day").format("YYYY-MM-DD");
    const adh = await store.adherence.listForWindow(from, to);
    const m = toMedication(doc, false);
    // Set together so the graph's first render already has this week's data.
    setWeek(buildWeek(m, indexTaken(adh.filter((a) => a.medId === params.id))));
    setMed(m);
  }, [params.id, store]);

  // The med can vanish underneath this screen (deleted from Edit); the delete
  // flow pops this screen, so a failed refetch here is expected, not an error.
  useFocusEffect(
    useCallback(() => {
      load().catch((e) => {
        if (__DEV__) console.warn("[detail] load failed", e);
      });
    }, [load])
  );

  if (!med) {
    return (
      <LightBackground>
        <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
          <DetailSkeleton />
        </SafeAreaView>
      </LightBackground>
    );
  }

  return (
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: 24,
            paddingTop: 8,
            paddingBottom: insets.bottom + 32,
          }}
          showsVerticalScrollIndicator={false}
        >
          <NavHeader
            onBack={() => router.back()}
            right={
              <Animated.View style={editPress.style}>
                <Pressable
                  onPress={() => {
                    haptic.light();
                    router.push(`/(app)/medication/${med.id}/edit` as never);
                  }}
                  onPressIn={editPress.onPressIn}
                  onPressOut={editPress.onPressOut}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel={med.kind === "supplement" ? "Edit supplement" : "Edit medication"}
                >
                  <Icon name="Pencil" size={20} color={color.teal} />
                </Pressable>
              </Animated.View>
            }
          />

          <Animated.View
            entering={FadeIn.duration(240)}
            style={{ flexDirection: "row", alignItems: "center", gap: 14, marginTop: 8 }}
          >
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 15,
                backgroundColor: color.pale,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="Pill" size={26} color={color.teal} strokeWidth={1.8} />
            </View>
            {/* The icon doesn't say which kind this is, so the heading does. */}
            <Text
              accessibilityRole="header"
              accessibilityLabel={`${med.name}${med.kind === "supplement" ? ", supplement" : ""}${med.asNeeded ? ", as needed" : ""}`}
              style={{
                fontFamily: font.serif,
                fontSize: 34,
                color: color.ink,
                flex: 1,
                lineHeight: 38,
              }}
            >
              {med.name}
            </Text>
          </Animated.View>

          <View style={{ flexDirection: "row", gap: 10, marginTop: 16, flexWrap: "wrap" }}>
            <Pill>{med.dose}</Pill>
            <Pill tone="sage">{med.freq}</Pill>
            {/* One pill per dose time, so twice/3× daily meds show every time. */}
            {med.times.map((t, i) => (
              <Pill key={`${t}-${i}`} leftIcon={<Icon name="Clock" size={13} color={color.forest} strokeWidth={1.8} />}>
                {formatHHmmTo12h(t)}
              </Pill>
            ))}
          </View>

          {med.note ? (
            <View style={[styles.card, { padding: 16, marginTop: 18 }]}>
              <SectionLabel style={{ paddingTop: 0, paddingBottom: 6 }}>Instructions</SectionLabel>
              <Text style={{ fontFamily: font.regular, fontSize: 15, color: color.ink, lineHeight: 22 }}>
                {med.note}
              </Text>
            </View>
          ) : null}

          <View style={[styles.card, { padding: 18, marginTop: 16 }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14 }}>
              <SectionLabel style={{ paddingTop: 0, paddingBottom: 0 }}>This week</SectionLabel>
              <Text style={{ fontFamily: font.medium, fontSize: 13, color: color.teal }}>
                {week.percent === null ? "Nothing due yet" : `${week.percent}% taken`}
              </Text>
            </View>
            <MiniGraph days={week.marks} />
            {/* Day letters are covered by the graph's spoken summary. */}
            <View
              style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {WEEK_LABELS.map((d, i) => (
                <Text
                  key={i}
                  style={{
                    fontFamily: i === week.todayIdx ? font.medium : font.regular,
                    fontSize: 12,
                    color: i === week.todayIdx ? color.teal : color.gray,
                    flex: 1,
                    textAlign: "center",
                  }}
                >
                  {d}
                </Text>
              ))}
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </LightBackground>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.hairline,
    borderRadius: 22,
  },
});
