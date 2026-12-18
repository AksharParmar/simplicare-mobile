// Schedule controls shared by the add and edit forms: scheduled vs as-needed,
// an optional course length, and the suggestions that go with them.
import dayjs from "dayjs";
import { Pressable, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { endDateForDays } from "../../../lib/api/medications";
import { color, font, radius } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { Icon, type IconName } from "../primitives/Icon";
import { Segmented } from "../primitives/Segmented";
import { Toggle } from "../primitives/Toggle";

const fade = FadeIn.duration(200);
const fadeOut = FadeOut.duration(120);

export function AsNeededPicker({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ gap: 7 }}>
      <Text style={labelStyle}>When</Text>
      <Segmented<"scheduled" | "prn">
        options={[
          { value: "scheduled", label: "On a schedule", icon: "Clock" },
          { value: "prn", label: "As needed", icon: "Plus" },
        ]}
        value={value ? "prn" : "scheduled"}
        onChange={(v) => onChange(v === "prn")}
        fontSize={14}
      />
      {value ? (
        <Animated.Text entering={fade} exiting={fadeOut} style={hintStyle}>
          No reminders and nothing counts as missed. Log it from Home when you take it.
        </Animated.Text>
      ) : null}
    </View>
  );
}

const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// Which days of the week. Empty means every day. The anchor is the weekday
// itself, so a Monday injection stays on Mondays whenever it was added.
export function WeekdayPicker({ value, onChange }: { value: number[]; onChange: (days: number[]) => void }) {
  const every = value.length === 0 || value.length === 7;
  const toggle = (d: number) => {
    haptic.selection();
    const base = every ? [] : value;
    const next = base.includes(d) ? base.filter((x) => x !== d) : [...base, d].sort();
    onChange(next.length === 7 ? [] : next);
  };
  return (
    <View style={{ gap: 7 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={labelStyle}>Days</Text>
        {every ? (
          <Text style={{ fontFamily: font.medium, fontSize: 12, color: color.teal }}>Every day</Text>
        ) : (
          <Pressable onPress={() => onChange([])} hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }} accessibilityRole="button">
            <Text style={{ fontFamily: font.medium, fontSize: 12, color: color.teal }}>Set to every day</Text>
          </Pressable>
        )}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        {DAY_LETTERS.map((l, d) => {
          const on = every || value.includes(d);
          return (
            <Pressable
              key={d}
              onPress={() => toggle(d)}
              // 40pt circles plus slop reach 44pt without crowding the row.
              hitSlop={{ top: 2, bottom: 2, left: 2, right: 2 }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={DAY_NAMES[d]}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 1,
                borderColor: on ? color.teal : color.inputBorder,
                backgroundColor: on ? (every ? color.pale : color.teal) : color.surface,
              }}
            >
              <Text
                maxFontSizeMultiplier={1.3}
                style={{ fontFamily: font.medium, fontSize: 14, color: on ? (every ? color.teal2 : "#fff") : color.gray }}
              >
                {l}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// Medications only: one more nudge if a dose is still unchecked.
export function FollowUpToggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    // One labelled switch for screen readers (Toggle itself has no label).
    <View
      accessible
      accessibilityRole="switch"
      accessibilityLabel="Remind me again"
      accessibilityHint="One more nudge 30 minutes later if it isn't checked off."
      accessibilityState={{ checked: value }}
      accessibilityActions={[{ name: "activate" }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName !== "activate") return;
        haptic.selection();
        onChange(!value);
      }}
      style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: font.medium, fontSize: 15, color: color.ink }}>Remind me again</Text>
        <Text style={hintStyle}>One more nudge 30 minutes later if it isn&apos;t checked off.</Text>
      </View>
      <Toggle value={value} onValueChange={onChange} />
    </View>
  );
}

const COURSE_DAYS = [5, 7, 10, 14];

// Optional end date. Collapsed behind a link until asked for, so ongoing
// items (the common case) don't see it.
export function CourseField({
  endDate,
  onChange,
  open,
  onOpen,
}: {
  endDate?: string;
  onChange: (endDate: string | undefined) => void;
  open: boolean;
  onOpen: () => void;
}) {
  if (!open && !endDate) {
    return (
      <Pressable onPress={onOpen} hitSlop={10} accessibilityRole="button" style={linkRow}>
        <Icon name="Calendar" size={15} color={color.teal} strokeWidth={1.8} />
        <Text style={{ fontFamily: font.medium, fontSize: 14, color: color.teal }}>Add an end date</Text>
      </Pressable>
    );
  }
  const preset = COURSE_DAYS.find((n) => endDate === endDateForDays(n));
  const custom = endDate && !preset;
  return (
    <Animated.View entering={fade} style={{ gap: 7 }}>
      <Text style={labelStyle}>Ends</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        <Chip label="Ongoing" on={!endDate} onPress={() => onChange(undefined)} />
        {COURSE_DAYS.map((n) => (
          <Chip key={n} label={`${n} days`} on={preset === n} onPress={() => onChange(endDateForDays(n))} />
        ))}
        {custom ? <Chip label={`Until ${dayjs(endDate).format("MMM D")}`} on onPress={() => {}} /> : null}
      </View>
      {endDate ? (
        <Text style={hintStyle}>
          Last day {dayjs(endDate).format("ddd, MMM D")}. Reminders stop after that. Follow your prescriber&apos;s
          instructions on how long to take it.
        </Text>
      ) : null}
    </Animated.View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        if (on) return;
        haptic.selection();
        onPress();
      }}
      hitSlop={{ top: 3, bottom: 3 }}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={{
        paddingHorizontal: 13,
        paddingVertical: 8,
        minHeight: 38,
        justifyContent: "center",
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: on ? color.teal : color.inputBorder,
        backgroundColor: on ? color.teal : color.surface,
      }}
    >
      <Text style={{ fontFamily: font.medium, fontSize: 13, color: on ? "#fff" : color.ink }}>{label}</Text>
    </Pressable>
  );
}

// A suggestion the user can act on or dismiss. Never applied on its own.
export function Suggestion({
  icon,
  text,
  action,
  onAction,
  onDismiss,
}: {
  icon: IconName;
  text: string;
  action: string;
  onAction: () => void;
  onDismiss: () => void;
}) {
  return (
    <Animated.View
      entering={fade}
      exiting={fadeOut}
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: "row",
        gap: 10,
        padding: 12,
        borderRadius: 16,
        backgroundColor: color.pale,
        alignItems: "flex-start",
      }}
    >
      <Icon name={icon} size={16} color={color.teal2} strokeWidth={1.9} />
      <View style={{ flex: 1, gap: 8 }}>
        <Text style={{ fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: color.forest }}>{text}</Text>
        <View style={{ flexDirection: "row", gap: 16 }}>
          <Pressable onPress={onAction} hitSlop={linkSlop} accessibilityRole="button">
            <Text style={{ fontFamily: font.medium, fontSize: 13, color: color.teal2 }}>{action}</Text>
          </Pressable>
          <Pressable onPress={onDismiss} hitSlop={linkSlop} accessibilityRole="button">
            <Text style={{ fontFamily: font.medium, fontSize: 13, color: color.gray }}>Not now</Text>
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}

// Names usually taken as a short course. Only used to offer an end date.
const COURSE_HINTS = [
  "amoxicillin", "augmentin", "azithromycin", "z-pak", "zpak", "cephalexin", "keflex", "ciprofloxacin",
  "cipro", "doxycycline", "levofloxacin", "metronidazole", "flagyl", "nitrofurantoin", "macrobid",
  "clindamycin", "penicillin", "bactrim", "sulfamethoxazole", "prednisone", "prednisolone",
  "methylprednisolone", "medrol", "oseltamivir", "tamiflu", "paxlovid", "fluconazole", "valacyclovir",
];

export function looksLikeCourse(name: string): boolean {
  const n = name.trim().toLowerCase();
  return n.length >= 4 && COURSE_HINTS.some((h) => n.startsWith(h) || n.includes(` ${h}`));
}

const labelStyle = { fontFamily: font.regular, fontSize: 13, color: color.gray } as const;
const hintStyle = { fontFamily: font.regular, fontSize: 12, lineHeight: 17, color: color.gray, paddingHorizontal: 2 } as const;
// Text-only buttons: slop takes a ~16pt line to a 44pt target.
const linkSlop = { top: 14, bottom: 14, left: 8, right: 8 };
const linkRow = { flexDirection: "row", alignItems: "center", gap: 7, paddingVertical: 4 } as const;
