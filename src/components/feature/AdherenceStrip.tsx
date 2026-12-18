import dayjs from "dayjs";
import { Pressable, Text, View } from "react-native";
import { color, font } from "../../theme/tokens";
import { GlassCard } from "../primitives/GlassCard";
import { Icon } from "../primitives/Icon";
import { Pill } from "../primitives/Pill";
import { SectionLabel } from "../primitives/SectionLabel";

// "none" = nothing was scheduled that day (e.g. before any med existed), so it
// is neither taken nor missed. Today shows "taken" once all its doses are.
export type DayState = "taken" | "missed" | "today" | "upcoming" | "none";

type Props = {
  percent: number;
  streakDays: number;
  // "medication" when the streak only counts medications (user tracks both).
  streakNoun?: string;
  weekStates: DayState[];
  // Which column is today, so its label stays highlighted even once "taken".
  todayIdx?: number;
  weekLabels?: string[];
  onPress?: () => void;
};

// Sunday-first to match dayjs's default `startOf("week")` used by the screens
// that feed this strip (and the adherence calendar). A Monday-first list here
// shifts the "today" marker onto the wrong column.
const DEFAULT_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

const STATE_WORDS: Record<DayState, string> = {
  taken: "all taken",
  missed: "missed",
  today: "today",
  upcoming: "upcoming",
  none: "nothing scheduled",
};

export function AdherenceStrip({
  percent,
  streakDays,
  streakNoun,
  weekStates,
  todayIdx,
  weekLabels = DEFAULT_LABELS,
  onPress,
}: Props) {
  const summary = weekLabels
    .map((_, i) => `${dayjs().day(i).format("dddd")}: ${STATE_WORDS[weekStates[i] ?? "upcoming"]}`)
    .join(", ");
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`This week, ${percent}% on track, ${streakDays}-day ${streakNoun ? `${streakNoun} ` : ""}streak. ${summary}`}
      accessibilityHint={onPress ? "Opens the adherence calendar" : undefined}
    >
      <GlassCard variant="glassLight" style={{ padding: 18, marginTop: 18 }}>
        {/* Wraps so the streak pill drops below the percentage at large text sizes. */}
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
            marginBottom: 14,
          }}
        >
          <View>
            <SectionLabel style={{ paddingTop: 0, paddingBottom: 0 }}>This week</SectionLabel>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 7, marginTop: 3 }}>
              <Text style={{ fontFamily: font.serif, fontSize: 27, color: color.forest, lineHeight: 28 }}>
                {percent}%
              </Text>
              <Text style={{ fontFamily: font.regular, fontSize: 12, color: color.gray }}>on track</Text>
            </View>
          </View>
          <Pill tone="pale" leftIcon={<Icon name="Flame" size={14} color={color.teal} />}>
            {streakDays}-day {streakNoun ? `${streakNoun} ` : ""}streak
          </Pill>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          {weekLabels.map((d, i) => {
            const s = weekStates[i] ?? "upcoming";
            const bg =
              s === "taken"
                ? color.teal
                : s === "missed"
                  ? "rgba(0,0,0,0.07)"
                  : "transparent";
            const isToday = i === todayIdx || s === "today";
            const borderWidth = s === "today" ? 2 : s === "upcoming" ? 1.5 : s === "none" ? 1 : 0;
            const borderStyle = s === "upcoming" ? "dashed" : "solid";
            const borderC =
              s === "today" ? color.teal : s === "none" ? color.hairline : "rgba(0,0,0,0.18)";
            const labelColor = isToday ? color.teal : color.gray;
            return (
              <View key={i} style={{ alignItems: "center", gap: 7 }}>
                <Text
                  maxFontSizeMultiplier={1.6}
                  style={{
                    fontFamily: font.regular,
                    fontSize: 11,
                    color: labelColor,
                    fontWeight: isToday ? "600" : "400",
                  }}
                >
                  {d}
                </Text>
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: bg,
                    borderWidth,
                    borderColor: borderC,
                    borderStyle: borderStyle as "solid" | "dashed",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {s === "taken" ? <Icon name="Check" size={15} color="#fff" strokeWidth={2.6} /> : null}
                  {s === "missed" ? <Icon name="X" size={13} color={color.gray} strokeWidth={2.2} /> : null}
                  {s === "today" ? (
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color.teal }} />
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      </GlassCard>
    </Pressable>
  );
}
