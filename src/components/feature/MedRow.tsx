import { Pressable, Text, View } from "react-native";
import { color, font } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { Check } from "../primitives/Check";
import { Icon } from "../primitives/Icon";

type Props = {
  name: string;
  timeLabel: string;
  dose: string;
  taken: boolean;
  first?: boolean;
  onToggle: () => void;
  onOpen?: () => void;
};

export function MedRow({ name, timeLabel, dose, taken, first, onToggle, onOpen }: Props) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        paddingVertical: 13,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: "rgba(0,0,0,0.06)",
      }}
    >
      {/* Our own pressable around a display-only Check, so the toggle can carry
          a label (Check has no label prop). Same haptics as Check's own. */}
      <Pressable
        onPress={() => {
          if (taken) haptic.light();
          else haptic.success();
          onToggle();
        }}
        hitSlop={10}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: taken }}
        accessibilityLabel={`Mark ${name} ${timeLabel} dose ${taken ? "not taken" : "taken"}`}
      >
        <Check done={taken} />
      </Pressable>
      <Pressable
        onPress={onOpen}
        disabled={!onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${timeLabel}, ${dose}${taken ? ", taken" : ""}`}
        accessibilityHint={onOpen ? "Opens medication details" : undefined}
        style={{ flex: 1, flexDirection: "column", gap: 2 }}
      >
        <Text
          style={{
            fontFamily: font.medium,
            fontSize: 16,
            color: taken ? color.gray : color.ink,
            textDecorationLine: taken ? "line-through" : "none",
          }}
          numberOfLines={1}
        >
          {name}
        </Text>
        <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray }} numberOfLines={1}>
          {timeLabel} · {dose}
          {taken ? " · Taken" : ""}
        </Text>
      </Pressable>
      {onOpen ? (
        <Pressable
          onPress={onOpen}
          hitSlop={10}
          style={{ padding: 4 }}
          accessibilityRole="button"
          accessibilityLabel={`${name} details`}
        >
          <Icon name="ChevronRight" size={18} color="#C9C8C2" />
        </Pressable>
      ) : null}
    </View>
  );
}
