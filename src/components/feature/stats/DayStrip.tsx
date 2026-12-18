// Thirty slim bars, one per day, oldest first. Medications use the app's
// usual teal/gray; supplements use honey and never mark a day as "missed".
import { Text, View } from "react-native";
import { color, font } from "../../../theme/tokens";
import { plural, type StripDay, type StripState } from "./compute";

type Tone = "medication" | "supplement";

const FILL: Record<Tone, Record<StripState, string>> = {
  medication: { taken: color.teal, missed: "rgba(0,0,0,0.09)", none: "transparent", today: "transparent" },
  supplement: { taken: color.honey, missed: color.honeyPale, none: "transparent", today: "transparent" },
};

const RING: Record<Tone, string> = { medication: color.teal, supplement: color.honey };

export function DayStrip({ days, tone, label }: { days: StripDay[]; tone: Tone; label: string }) {
  return (
    <View accessible accessibilityLabel={label} style={{ marginTop: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 3, height: 30 }}>
        {days.map(({ date, state }) => (
          <View
            key={date.format("YYYY-MM-DD")}
            style={{
              flex: 1,
              // Days with nothing due sink to a short tick so they read as a gap.
              height: state === "none" ? 6 : "100%",
              borderRadius: 3,
              backgroundColor: state === "none" ? color.hairline : FILL[tone][state],
              borderWidth: state === "today" ? 1.5 : 0,
              borderColor: RING[tone],
            }}
          />
        ))}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
        <Text style={{ fontFamily: font.regular, fontSize: 11, color: color.gray }}>
          {days[0]?.date.format("MMM D")}
        </Text>
        <Text style={{ fontFamily: font.regular, fontSize: 11, color: color.gray }}>Today</Text>
      </View>
    </View>
  );
}

// "Last 30 days: 24 days all taken, 2 missed, 4 with nothing due."
export function stripSummary(days: StripDay[], tone: Tone): string {
  const count = (s: StripState) => days.filter((d) => d.state === s).length;
  const parts = [`${plural(count("taken"), "day")} ${tone === "medication" ? "all taken" : "taken"}`];
  if (count("missed")) parts.push(tone === "medication" ? `${count("missed")} missed` : `${count("missed")} not taken`);
  if (count("none")) parts.push(`${count("none")} with nothing due`);
  if (count("today")) parts.push("today still in progress");
  return `Last ${days.length} days: ${parts.join(", ")}.`;
}
