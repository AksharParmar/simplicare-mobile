import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { color, font } from "../../theme/tokens";
import { Icon, type IconName } from "../primitives/Icon";

type SettingRowProps = {
  icon: IconName;
  label: string;
  rightText?: string;
  onPress?: () => void;
  isLast?: boolean;
};

export function SettingRow({ icon, label, rightText, onPress, isLast = false }: SettingRowProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        !isLast && styles.rowDivider,
        // iOS-style cell highlight rather than dimming the whole row.
        pressed && styles.rowPressed,
      ]}
      accessibilityRole="button"
    >
      <View style={styles.iconBox}>
        <Icon name={icon} size={20} color={color.teal} strokeWidth={1.8} />
      </View>
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
      {rightText ? (
        // Keyed so a cycled value (e.g. Manual → Scan) fades in, not swaps.
        <Animated.Text key={rightText} entering={FadeIn.duration(200)} style={styles.right}>
          {rightText}
        </Animated.Text>
      ) : null}
      <Icon name="ChevronRight" size={18} color="#C9C8C2" />
    </Pressable>
  );
}

type GroupProps = {
  children: ReactNode;
};

export function SettingsGroup({ children }: GroupProps) {
  return <View style={styles.card}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: color.hairline,
    paddingHorizontal: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 4,
    gap: 14,
  },
  rowPressed: {
    backgroundColor: "rgba(29,158,117,0.07)",
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.06)",
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: color.pale,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 16,
    color: color.ink,
  },
  right: {
    fontFamily: font.regular,
    fontSize: 14,
    color: color.gray,
    marginRight: 6,
  },
});
