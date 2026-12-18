// Three cards for "What do you want to track?" — onboarding and Settings.
import { Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { usePressScale } from "../../hooks/usePressScale";
import { pressScale } from "../../theme/motion";
import { color, font } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { FOCUS_OPTIONS } from "../../utils/item-kind";
import type { Focus } from "../../utils/profile-prefs";
import { Icon } from "../primitives/Icon";

type Props = {
  value: Focus;
  onChange: (next: Focus) => void;
  // White-on-forest styling for the onboarding screens.
  glass?: boolean;
};

export function FocusPicker({ value, onChange, glass = false }: Props) {
  return (
    <View style={{ gap: 10 }} accessibilityRole="radiogroup">
      {FOCUS_OPTIONS.map((o) => (
        <FocusCard
          key={o.value}
          option={o}
          selected={o.value === value}
          glass={glass}
          onPress={() => {
            if (o.value === value) return;
            haptic.selection();
            onChange(o.value);
          }}
        />
      ))}
    </View>
  );
}

function FocusCard({
  option,
  selected,
  glass,
  onPress,
}: {
  option: (typeof FOCUS_OPTIONS)[number];
  selected: boolean;
  glass: boolean;
  onPress: () => void;
}) {
  const press = usePressScale(pressScale.card);
  const supp = option.value === "supplements";
  const accent = glass ? color.sage : supp ? color.honey : color.teal;
  const iconBg = glass ? color.whiteAlpha.a10 : supp ? color.honeyPale : color.pale;
  return (
    <Animated.View style={press.style}>
      <Pressable
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        accessibilityRole="radio"
        accessibilityState={{ checked: selected }}
        accessibilityLabel={`${option.title}. ${option.body}`}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 14,
          padding: 14,
          borderRadius: 18,
          borderWidth: selected ? 2 : 1,
          borderColor: selected ? accent : glass ? color.whiteAlpha.a16 : color.inputBorder,
          backgroundColor: glass
            ? selected
              ? color.whiteAlpha.a14
              : color.whiteAlpha.a05
            : color.surface,
        }}
      >
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: 12,
            backgroundColor: iconBg,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name={option.icon} size={20} color={accent} strokeWidth={1.8} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: font.medium, fontSize: 16, color: glass ? "#fff" : color.ink }}>
            {option.title}
          </Text>
          <Text
            style={{
              fontFamily: font.regular,
              fontSize: 13,
              lineHeight: 18,
              color: glass ? color.whiteAlpha.a66 : color.gray,
            }}
          >
            {option.body}
          </Text>
        </View>
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 11,
            borderWidth: selected ? 0 : 1.5,
            borderColor: glass ? color.whiteAlpha.a30 : color.inputBorder,
            backgroundColor: selected ? accent : "transparent",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {selected ? <Icon name="Check" size={14} color={glass ? color.forest : "#fff"} strokeWidth={2.6} /> : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}
