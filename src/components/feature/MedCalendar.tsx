import dayjs, { type Dayjs } from "dayjs";
import { type ReactNode, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { FadeIn, FadeInLeft, FadeInRight } from "react-native-reanimated";
import { type Dose, type Medication, expandDosesForDate } from "../../../lib/api/medications";
import type { CalendarRange, CalendarStyle } from "../../utils/profile-prefs";
import { usePressScale } from "../../hooks/usePressScale";
import { pressScale } from "../../theme/motion";
import { color, font } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { GlassCard } from "../primitives/GlassCard";
import { Icon } from "../primitives/Icon";
import { Segmented } from "../primitives/Segmented";
import { SectionLabel } from "../primitives/SectionLabel";

// Each med carries one or more dose times for the day plus, optionally, an
// "every N days" interval. Doses are resolved per-date so interval meds only
// appear on the days they actually fall on, and no med appears before the day
// it was created (see `isActiveOn`).

type Props = {
  meds: Medication[];
  style: CalendarStyle;
  range: CalendarRange;
  anchor: Dayjs;
  onChangeAnchor: (next: Dayjs) => void;
  onChangeRange: (next: CalendarRange) => void;
  onOpenMed: (id: string) => void;
};

type DosesForDate = (d: Dayjs) => Dose[];

const RANGE_OPTIONS: { value: CalendarRange; label: string }[] = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
];

function StepButton({ onPress, label, children }: { onPress: () => void; label: string; children: ReactNode }) {
  const press = usePressScale(pressScale.icon);
  return (
    <Animated.View style={press.style}>
      <Pressable
        onPress={() => {
          haptic.selection();
          onPress();
        }}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
const WEEKDAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

// ── Shared: one dose "event" pill ───────────────────────────────────────────
function EventRow({ dose, onPress }: { dose: Dose; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${dose.med.name}, ${dose.med.dose}, ${dose.timeLabel}`}
      accessibilityHint="Opens medication details"
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 14,
        backgroundColor: pressed ? color.pale : color.surface,
        borderWidth: 1,
        borderColor: color.hairline,
      })}
    >
      <View style={{ width: 4, height: 34, borderRadius: 2, backgroundColor: color.teal }} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: font.medium, fontSize: 15, color: color.ink }} numberOfLines={1}>
          {dose.med.name}
        </Text>
        <Text style={{ fontFamily: font.regular, fontSize: 12, color: color.gray }} numberOfLines={1}>
          {dose.med.dose}
        </Text>
      </View>
      <Text style={{ fontFamily: font.medium, fontSize: 13, color: color.forest }}>{dose.timeLabel}</Text>
    </Pressable>
  );
}

function DayEmpty() {
  return (
    <Text
      style={{
        fontFamily: font.regular,
        fontSize: 13,
        color: color.gray,
        paddingVertical: 14,
        textAlign: "center",
      }}
    >
      Nothing scheduled.
    </Text>
  );
}

// ── Agenda: a single day's time-sorted list ─────────────────────────────────
function AgendaDay({ doses, onOpenMed }: { doses: Dose[]; onOpenMed: (id: string) => void }) {
  if (!doses.length) return <DayEmpty />;
  return (
    <View style={{ gap: 8 }}>
      {doses.map((d) => (
        <EventRow key={d.key} dose={d} onPress={() => onOpenMed(d.med.id)} />
      ))}
    </View>
  );
}

// ── Agenda: a week, one section per day ──────────────────────────────────────
function AgendaWeek({
  dosesForDate,
  weekStart,
  onOpenMed,
}: {
  dosesForDate: DosesForDate;
  weekStart: Dayjs;
  onOpenMed: (id: string) => void;
}) {
  const today = dayjs().startOf("day");
  return (
    <View style={{ gap: 16 }}>
      {Array.from({ length: 7 }, (_, i) => {
        const d = weekStart.add(i, "day");
        const isToday = d.isSame(today, "day");
        return (
          <View key={i}>
            <Text
              style={{
                fontFamily: font.medium,
                fontSize: 13,
                color: isToday ? color.teal : color.gray,
                marginBottom: 8,
              }}
            >
              {d.format("ddd, MMM D")}
              {isToday ? " · Today" : ""}
            </Text>
            <AgendaDay doses={dosesForDate(d)} onOpenMed={onOpenMed} />
          </View>
        );
      })}
    </View>
  );
}

// ── Time grid helpers ───────────────────────────────────────────────────────
function hourRange(doses: Dose[]): [number, number] {
  if (!doses.length) return [6, 22];
  const hours = doses.map((d) => Number(d.timeHHmm.split(":")[0] || "0"));
  return [Math.max(0, Math.min(...hours) - 1), Math.min(23, Math.max(...hours) + 1)];
}

function groupByHour(doses: Dose[]): Record<number, Dose[]> {
  const byHour: Record<number, Dose[]> = {};
  doses.forEach((d) => {
    const h = Number(d.timeHHmm.split(":")[0] || "0");
    (byHour[h] = byHour[h] ?? []).push(d);
  });
  return byHour;
}

function hourLabel12(h: number): string {
  return `${h % 12 === 0 ? 12 : h % 12} ${h >= 12 ? "PM" : "AM"}`;
}

// ── Time grid: hour rows for a single day ───────────────────────────────────
function TimeGridDay({ doses, onOpenMed }: { doses: Dose[]; onOpenMed: (id: string) => void }) {
  const [from, to] = hourRange(doses);
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const byHour = groupByHour(doses);
  return (
    <View>
      {hours.map((h) => (
        <View key={h} style={{ flexDirection: "row", minHeight: 48 }}>
          <View style={{ width: 52, paddingTop: 2 }}>
            <Text style={{ fontFamily: font.regular, fontSize: 11, color: color.gray }}>{hourLabel12(h)}</Text>
          </View>
          <View
            style={{
              flex: 1,
              borderTopWidth: 1,
              borderTopColor: "rgba(0,0,0,0.06)",
              paddingVertical: 4,
              gap: 6,
            }}
          >
            {(byHour[h] ?? []).map((d) => (
              <EventRow key={d.key} dose={d} onPress={() => onOpenMed(d.med.id)} />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

// ── Time grid: 7-column compact week ─────────────────────────────────────────
function TimeGridWeek({
  dosesForDate,
  weekStart,
  onOpenMed,
}: {
  dosesForDate: DosesForDate;
  weekStart: Dayjs;
  onOpenMed: (id: string) => void;
}) {
  const dayDoses = Array.from({ length: 7 }, (_, i) => dosesForDate(weekStart.add(i, "day")));
  const byHourPerDay = dayDoses.map(groupByHour);
  const [from, to] = hourRange(dayDoses.flat());
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const today = dayjs().startOf("day");
  return (
    <View>
      <View style={{ flexDirection: "row", marginBottom: 4 }}>
        <View style={{ width: 38 }} />
        {Array.from({ length: 7 }, (_, i) => {
          const d = weekStart.add(i, "day");
          const isToday = d.isSame(today, "day");
          return (
            <View key={i} style={{ flex: 1, alignItems: "center" }}>
              <Text style={{ fontFamily: font.medium, fontSize: 10, color: isToday ? color.teal : color.gray }}>
                {WEEKDAY_LABELS[i]}
              </Text>
              <Text style={{ fontFamily: font.regular, fontSize: 11, color: isToday ? color.teal : color.ink }}>
                {d.date()}
              </Text>
            </View>
          );
        })}
      </View>
      {hours.map((h) => (
        <View key={h} style={{ flexDirection: "row", minHeight: 40 }}>
          <View style={{ width: 38, paddingTop: 2 }}>
            <Text style={{ fontFamily: font.regular, fontSize: 9, color: color.gray }}>
              {hourLabel12(h)}
            </Text>
          </View>
          {Array.from({ length: 7 }, (_, i) => (
            <View
              key={i}
              style={{
                flex: 1,
                borderTopWidth: 1,
                borderLeftWidth: i === 0 ? 1 : 0,
                borderColor: "rgba(0,0,0,0.05)",
                padding: 2,
                gap: 2,
              }}
            >
              {(byHourPerDay[i][h] ?? []).map((d) => (
                <Pressable
                  key={d.key}
                  onPress={() => onOpenMed(d.med.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${d.med.name}, ${weekStart.add(i, "day").format("dddd")} ${d.timeLabel}`}
                  style={{ backgroundColor: color.pale, borderRadius: 5, paddingHorizontal: 3, paddingVertical: 2 }}
                >
                  <Text style={{ fontFamily: font.medium, fontSize: 8, color: color.forest }} numberOfLines={1}>
                    {d.med.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

// ── Month grid with per-day dose dots ───────────────────────────────────────
function MonthGrid({
  dosesForDate,
  anchor,
  onSelectDay,
}: {
  dosesForDate: DosesForDate;
  anchor: Dayjs;
  onSelectDay: (d: Dayjs) => void;
}) {
  const gridStart = anchor.startOf("month").startOf("week");
  const today = dayjs().startOf("day");
  const cells = Array.from({ length: 42 }, (_, i) => gridStart.add(i, "day"));
  const weeks: Dayjs[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  return (
    <View>
      <View style={{ flexDirection: "row", marginBottom: 6 }}>
        {WEEKDAY_LABELS.map((d, i) => (
          <Text
            key={i}
            style={{ flex: 1, textAlign: "center", fontFamily: font.medium, fontSize: 11, color: color.gray }}
          >
            {d}
          </Text>
        ))}
      </View>
      {weeks.map((wk, wi) => (
        <View key={wi} style={{ flexDirection: "row" }}>
          {wk.map((d, di) => {
            const inMonth = d.month() === anchor.month();
            const isToday = d.isSame(today, "day");
            const isSelected = d.isSame(anchor, "day");
            const hasDoses = inMonth && dosesForDate(d).length > 0;
            return (
              <Pressable
                key={di}
                onPress={() => onSelectDay(d)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${d.format("dddd, MMMM D")}${isToday ? ", today" : ""}${hasDoses ? ", doses scheduled" : ""}`}
                style={{ flex: 1, alignItems: "center", paddingVertical: 5 }}
              >
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: isSelected ? color.teal : "transparent",
                    borderWidth: isToday && !isSelected ? 2 : 0,
                    borderColor: color.teal,
                    opacity: inMonth ? 1 : 0.3,
                  }}
                >
                  <Text style={{ fontFamily: font.regular, fontSize: 13, color: isSelected ? "#fff" : color.ink }}>
                    {d.date()}
                  </Text>
                </View>
                <View
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: 3,
                    marginTop: 3,
                    backgroundColor: hasDoses && !isSelected ? color.teal : "transparent",
                  }}
                />
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

// ── Header helpers ───────────────────────────────────────────────────────────
function rangeTitle(range: CalendarRange, anchor: Dayjs): string {
  if (range === "day") return anchor.format("ddd, MMM D");
  if (range === "month") return anchor.format("MMMM YYYY");
  const start = anchor.startOf("week");
  return `${start.format("MMM D")} – ${start.add(6, "day").format("MMM D")}`;
}

function step(range: CalendarRange, anchor: Dayjs, dir: 1 | -1): Dayjs {
  if (range === "day") return anchor.add(dir, "day");
  if (range === "week") return anchor.add(dir, "week");
  return anchor.add(dir, "month");
}

export function MedCalendar({
  meds,
  style,
  range,
  anchor,
  onChangeAnchor,
  onChangeRange,
  onOpenMed,
}: Props) {
  const dosesForDate: DosesForDate = (d) => expandDosesForDate(meds, d);
  const weekStart = anchor.startOf("week");
  // Direction of the last prev/next step, so the new page slides in from
  // that side. Picking a day inside the month grid keeps the same page key,
  // so it doesn't slide.
  const [dir, setDir] = useState<1 | -1>(1);
  const pageKey = `${range}:${
    range === "month"
      ? anchor.format("YYYY-MM")
      : range === "week"
        ? weekStart.format("YYYY-MM-DD")
        : anchor.format("YYYY-MM-DD")
  }`;
  const go = (by: 1 | -1) => {
    setDir(by);
    onChangeAnchor(step(range, anchor, by));
  };

  let body: ReactNode;
  if (range === "month") {
    body = (
      <View style={{ gap: 16 }}>
        <MonthGrid dosesForDate={dosesForDate} anchor={anchor} onSelectDay={onChangeAnchor} />
        <View>
          <SectionLabel style={{ paddingTop: 0 }}>{anchor.format("ddd, MMM D")}</SectionLabel>
          {style === "agenda" ? (
            <AgendaDay doses={dosesForDate(anchor)} onOpenMed={onOpenMed} />
          ) : (
            <TimeGridDay doses={dosesForDate(anchor)} onOpenMed={onOpenMed} />
          )}
        </View>
      </View>
    );
  } else if (range === "day") {
    body =
      style === "agenda" ? (
        <AgendaDay doses={dosesForDate(anchor)} onOpenMed={onOpenMed} />
      ) : (
        <TimeGridDay doses={dosesForDate(anchor)} onOpenMed={onOpenMed} />
      );
  } else {
    body =
      style === "grid" ? (
        <TimeGridWeek dosesForDate={dosesForDate} weekStart={weekStart} onOpenMed={onOpenMed} />
      ) : (
        <AgendaWeek dosesForDate={dosesForDate} weekStart={weekStart} onOpenMed={onOpenMed} />
      );
  }

  return (
    <View style={{ gap: 14 }}>
      {/* Range segmented control */}
      <Segmented options={RANGE_OPTIONS} value={range} onChange={onChangeRange} height={36} />

      {/* Prev / title / next */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <StepButton onPress={() => go(-1)} label={`Previous ${range}`}>
          <Icon name="ChevronLeft" size={22} color={color.ink} />
        </StepButton>
        <Animated.Text
          key={pageKey}
          entering={FadeIn.duration(200)}
          style={{ fontFamily: font.serif, fontSize: 19, color: color.ink }}
        >
          {rangeTitle(range, anchor)}
        </Animated.Text>
        <StepButton onPress={() => go(1)} label={`Next ${range}`}>
          <Icon name="ChevronRight" size={22} color={color.ink} />
        </StepButton>
      </View>

      <GlassCard variant="glassLight" style={{ padding: 16 }}>
        <Animated.View key={pageKey} entering={(dir > 0 ? FadeInRight : FadeInLeft).duration(240)}>
          {body}
        </Animated.View>
      </GlassCard>
    </View>
  );
}
