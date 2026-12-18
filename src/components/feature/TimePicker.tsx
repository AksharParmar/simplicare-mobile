import DateTimePicker from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { color, font, radius } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { Icon } from "../primitives/Icon";
import { formatHHmmTo12h } from "../../utils/time";

type Props = {
  value: string;
  onChange: (hhmm: string) => void;
  // iOS: whether the wheel is expanded under the row. Pass both to control it
  // from outside (DoseTimes keeps only one open at a time); otherwise the
  // picker manages it itself.
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  // What the time is for, read by screen readers ("1st dose", "Time").
  label?: string;
};

function dateFromHHmm(hhmm: string): Date {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date();
  d.setHours(h ?? 8, m ?? 0, 0, 0);
  return d;
}

function hhmmFromDate(d: Date): string {
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

// A compact row showing the time. Tapping it opens the system picker: the
// clock dialog on Android, an inline wheel under the row on iOS. Keeping the
// wheel collapsed until asked for keeps forms short and stops scroll swipes
// from spinning a wheel and silently changing a dose time.
export function TimePicker({ value, onChange, open: openProp, onOpenChange, label = "Time" }: Props) {
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (next: boolean) => {
    if (openProp === undefined) setOpenState(next);
    onOpenChange?.(next);
  };
  const ios = Platform.OS === "ios";
  const expanded = ios && open;

  const toggle = () => {
    haptic.selection();
    setOpen(!open);
  };

  return (
    <View>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${formatHHmmTo12h(value)}`}
        accessibilityHint={expanded ? "Closes the time picker" : "Opens the time picker"}
        accessibilityState={{ expanded }}
        style={{
          height: 52,
          borderRadius: radius.sm,
          borderWidth: 1,
          borderColor: expanded ? color.teal : color.inputBorder,
          backgroundColor: color.surface,
          paddingHorizontal: 15,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Text style={{ fontFamily: font.regular, fontSize: 16, color: color.ink }}>
          {formatHHmmTo12h(value)}
        </Text>
        {expanded ? (
          <Text style={{ fontFamily: font.medium, fontSize: 14, color: color.teal }}>Done</Text>
        ) : (
          <Icon name="Clock" size={18} color={color.gray} />
        )}
      </Pressable>

      {expanded ? (
        <Animated.View
          entering={FadeIn.duration(180)}
          exiting={FadeOut.duration(120)}
          style={{
            marginTop: 8,
            backgroundColor: color.surface,
            borderWidth: 1,
            borderColor: "rgba(0,0,0,0.08)",
            borderRadius: radius.sm,
            paddingVertical: 4,
            alignItems: "center",
          }}
        >
          <DateTimePicker
            value={dateFromHHmm(value)}
            mode="time"
            display="spinner"
            onValueChange={(_e, d) => onChange(hhmmFromDate(d))}
            textColor={color.ink}
            style={{ height: 132 }}
          />
        </Animated.View>
      ) : null}

      {!ios && open ? (
        <DateTimePicker
          value={dateFromHHmm(value)}
          mode="time"
          is24Hour={false}
          onValueChange={(_e, d) => {
            setOpen(false);
            onChange(hhmmFromDate(d));
          }}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
    </View>
  );
}
