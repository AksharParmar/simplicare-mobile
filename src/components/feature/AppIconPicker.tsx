import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  APP_ICON_KEYS,
  APP_ICON_LABELS,
  type AppIconKey,
} from "../../utils/profile-prefs";
import { color, font } from "../../theme/tokens";
import { AppIcon } from "../primitives/AppIcon";

type Props = {
  selected: AppIconKey;
  onSelect: (key: AppIconKey) => void;
};

export function AppIconPicker({ selected, onSelect }: Props) {
  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 14, gap: 14 }}
      >
        {APP_ICON_KEYS.map((key) => {
          const isOn = key === selected;
          return (
            <Pressable
              key={key}
              onPress={() => onSelect(key)}
              accessibilityRole="button"
              accessibilityLabel={`${APP_ICON_LABELS[key]} app icon`}
              accessibilityState={{ selected: isOn }}
              style={({ pressed }) => [
                styles.tile,
                isOn && styles.tileOn,
                { opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <AppIcon name={key} size={62} />
              <Text style={[styles.label, isOn && styles.labelOn]} numberOfLines={1}>
                {APP_ICON_LABELS[key]}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: color.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: color.hairline,
  },
  tile: {
    width: 84,
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 16,
    gap: 8,
  },
  tileOn: {
    borderWidth: 2,
    borderColor: color.teal,
    backgroundColor: "rgba(29,158,117,0.06)",
  },
  label: {
    fontFamily: font.regular,
    fontSize: 12,
    color: color.gray,
  },
  labelOn: {
    color: color.teal,
    fontFamily: font.medium,
  },
});
