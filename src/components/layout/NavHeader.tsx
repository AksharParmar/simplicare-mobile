import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { color, font } from "../../theme/tokens";
import { Icon } from "../primitives/Icon";

type Props = {
  title?: string;
  onBack?: () => void;
  light?: boolean;
  right?: ReactNode;
};

export function NavHeader({ title, onBack, light = false, right }: Props) {
  const tintColor = light ? "#FFFFFF" : color.ink;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingTop: 6,
        paddingBottom: 14,
        minHeight: 40,
      }}
    >
      {onBack ? (
        <Pressable
          onPress={onBack}
          hitSlop={10}
          style={{ marginLeft: -6 }}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Icon name="ChevronLeft" size={26} color={tintColor} />
        </Pressable>
      ) : null}
      <Text
        accessibilityRole={title ? "header" : undefined}
        style={{
          fontFamily: font.medium,
          fontSize: 17,
          color: tintColor,
          flex: 1,
        }}
      >
        {title ?? ""}
      </Text>
      {right}
    </View>
  );
}
