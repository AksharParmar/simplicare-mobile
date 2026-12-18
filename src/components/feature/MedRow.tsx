import { Pressable, Text, View } from "react-native";
import { color, font } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { Check } from "../primitives/Check";
import { Icon } from "../primitives/Icon";
import type { ItemKind } from "../../utils/item-kind";
import { KindBadge } from "./KindBadge";

type Props = {
  name: string;
  timeLabel: string;
  dose: string;
  taken: boolean;
  first?: boolean;
  // Set when the list mixes medications and supplements.
  kind?: ItemKind;
  // Short status after the time, e.g. "Day 3 of 7".
  extra?: string;
  onToggle: () => void;
  onOpen?: () => void;
};

export function MedRow({ name, timeLabel, dose, taken, first, kind, extra, onToggle, onOpen }: Props) {
  // The badge is colour + icon + word; say the kind out loud too.
  const kindWord = kind === "supplement" ? ", supplement" : "";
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
        accessibilityLabel={`${name}${kindWord}, ${timeLabel} dose taken`}
      >
        <Check done={taken} />
      </Pressable>
      <Pressable
        onPress={onOpen}
        disabled={!onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${name}${kindWord}, ${timeLabel}${dose ? `, ${dose}` : ""}${extra ? `, ${extra}` : ""}${taken ? ", taken" : ", not taken"}`}
        accessibilityHint={onOpen ? "Opens details" : undefined}
        style={{ flex: 1, flexDirection: "column", gap: 2 }}
      >
        <Text
          style={{
            fontFamily: font.medium,
            fontSize: 16,
            color: taken ? color.gray : color.ink,
            textDecorationLine: taken ? "line-through" : "none",
          }}
          numberOfLines={2}
        >
          {name}
        </Text>
        {/* Time and dose wrap rather than truncate at large text sizes. */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
          <Text style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, flexShrink: 1 }}>
            {timeLabel}
            {dose ? ` · ${dose}` : ""}
            {extra ? ` · ${extra}` : ""}
            {taken ? " · Taken" : ""}
          </Text>
          {kind ? <KindBadge kind={kind} /> : null}
        </View>
      </Pressable>
      {onOpen ? (
        <Pressable
          onPress={onOpen}
          hitSlop={10}
          style={{ padding: 4 }}
          // Same action as the row itself, so screen readers skip it.
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <Icon name="ChevronRight" size={18} color="#C9C8C2" />
        </Pressable>
      ) : null}
    </View>
  );
}
