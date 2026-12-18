// Streak & stats: the last 30 days, worked out on the device from the
// store's items and check-ins.
import dayjs from "dayjs";
import { useFocusEffect, useRouter } from "expo-router";
import { type ReactNode, useCallback, useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { type Medication, toMedication } from "../../lib/api/medications";
import { type RawAdherence, useStore } from "../../lib/store";
import {
  AsNeededList,
  CourseList,
  ItemBreakdown,
  MedicationCard,
  StatsSection,
  SupplementCard,
} from "../../src/components/feature/stats/StatsSections";
import { buildStats, fetchStart, WINDOW_DAYS } from "../../src/components/feature/stats/compute";
import { LightBackground } from "../../src/components/layout/LightBackground";
import { NavHeader } from "../../src/components/layout/NavHeader";
import { Button } from "../../src/components/primitives/Button";
import { Icon } from "../../src/components/primitives/Icon";
import { Skeleton } from "../../src/components/primitives/Skeleton";
import { useFocusPref } from "../../src/hooks/useFocusPref";
import { color, font } from "../../src/theme/tokens";
import { focusCopy } from "../../src/utils/item-kind";

// First paint only: sections rise in, a beat apart.
const rise = (i: number) => FadeInDown.duration(380).delay(i * 70);

export default function StatsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const store = useStore();
  const copy = focusCopy(useFocusPref());
  const [data, setData] = useState<{ meds: Medication[]; records: RawAdherence[] } | null>(null);
  const [failed, setFailed] = useState(false);

  // Refetch on focus so a dose checked off elsewhere shows up on return.
  useFocusEffect(
    useCallback(() => {
      let live = true;
      (async () => {
        try {
          const meds = (await store.meds.list()).map((d) => toMedication(d, false));
          const today = dayjs().startOf("day");
          const records = await store.adherence.listForWindow(
            fetchStart(meds, today).format("YYYY-MM-DD"),
            today.format("YYYY-MM-DD")
          );
          if (live) {
            setData({ meds, records });
            setFailed(false);
          }
        } catch {
          if (live) setFailed(true);
        }
      })();
      return () => {
        live = false;
      };
    }, [store])
  );

  const stats = useMemo(() => (data ? buildStats(data.meds, data.records) : null), [data]);
  const sections: { key: string; node: ReactNode }[] = [];
  if (stats) {
    if (stats.medications)
      sections.push({
        key: "meds",
        node: (
          <StatsSection icon="Pill" title="Medications">
            <MedicationCard stats={stats.medications} />
          </StatsSection>
        ),
      });
    if (stats.supplements)
      sections.push({
        key: "supps",
        node: (
          <StatsSection icon="Leaf" title="Supplements">
            <SupplementCard stats={stats.supplements} />
          </StatsSection>
        ),
      });
    if (stats.items.length)
      sections.push({
        key: "items",
        node: (
          <StatsSection icon="SlidersHorizontal" title="By item">
            <ItemBreakdown items={stats.items} />
          </StatsSection>
        ),
      });
    if (stats.courses.length)
      sections.push({
        key: "courses",
        node: (
          <StatsSection icon="Calendar" title="Courses">
            <CourseList courses={stats.courses} />
          </StatsSection>
        ),
      });
    if (stats.asNeeded.length)
      sections.push({
        key: "prn",
        node: (
          <StatsSection icon="Plus" title="As needed">
            <AsNeededList items={stats.asNeeded} />
          </StatsSection>
        ),
      });
  }
  const empty = !!data && data.meds.length === 0;

  return (
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: insets.bottom + 32 }}
          showsVerticalScrollIndicator={false}
        >
          <NavHeader title="Streak & stats" onBack={() => router.back()} />

          {empty ? (
            <EmptyState addLabel={copy.addCta} onAdd={() => router.push("/quick-add" as never)} />
          ) : (
            <>
              <Animated.View entering={rise(0)}>
                <Text
                  accessibilityRole="header"
                  style={{ fontFamily: font.serif, fontSize: 34, lineHeight: 38, color: color.ink, marginTop: 8 }}
                >
                  Your last {WINDOW_DAYS} days.
                </Text>
                <Text style={{ fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: color.gray, marginTop: 6 }}>
                  Based on the doses you&apos;ve checked off.
                </Text>
              </Animated.View>

              {failed && !data ? (
                <Text style={{ fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: color.gray, marginTop: 24 }}>
                  Couldn&apos;t load your stats. Try again in a moment.
                </Text>
              ) : !stats ? (
                <View style={{ marginTop: 26, gap: 14 }}>
                  <Skeleton height={230} radius={22} />
                  <Skeleton height={140} radius={22} />
                </View>
              ) : (
                sections.map((s, i) => (
                  <Animated.View key={s.key} entering={rise(i + 1)}>
                    {s.node}
                  </Animated.View>
                ))
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </LightBackground>
  );
}

function EmptyState({ addLabel, onAdd }: { addLabel: string; onAdd: () => void }) {
  return (
    <View style={{ alignItems: "center", paddingTop: 48, paddingHorizontal: 16 }}>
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
        <Icon name="Flame" size={30} color={color.teal} strokeWidth={1.8} />
      </View>
      <Text
        accessibilityRole="header"
        style={{ fontFamily: font.serif, fontSize: 32, lineHeight: 36, color: color.ink, textAlign: "center" }}
      >
        No stats yet.
      </Text>
      <Text
        style={{
          fontFamily: font.regular,
          fontSize: 15,
          lineHeight: 22,
          color: color.gray,
          textAlign: "center",
          marginTop: 12,
          maxWidth: 280,
        }}
      >
        Add something to track and your streaks and history will show up here.
      </Text>
      <Button
        onPress={onAdd}
        leftIcon={<Icon name="Plus" size={18} color="#fff" />}
        style={{ marginTop: 24, minWidth: 240 }}
        fullWidth={false}
      >
        {addLabel}
      </Button>
    </View>
  );
}
