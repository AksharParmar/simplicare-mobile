import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import type { ReactNode } from "react";
import { useCallback } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { color } from "../../theme/tokens";

type Props = {
  children?: ReactNode;
  style?: ViewStyle;
};

export function LightBackground({ children, style }: Props) {
  // Dark status bar text on the light screens; see ForestBackground.
  useFocusEffect(
    useCallback(() => {
      StatusBar.setStyle("dark", true);
    }, [])
  );

  return (
    <View style={[{ flex: 1, backgroundColor: color.screen }, style]}>
      <LinearGradient
        colors={["rgba(225,245,238,0.9)", "rgba(225,245,238,0)"]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 0.55 }}
        style={StyleSheet.absoluteFill}
      />
      {children}
    </View>
  );
}
