import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import type { ReactNode } from "react";
import { useCallback, useEffect } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

type Props = {
  children?: ReactNode;
  style?: ViewStyle;
};

// Fade-to-zero of the same hue — interpolating the alpha channel only avoids
// the dark midpoint band that `"transparent"` (rgba(0,0,0,0)) would create.
const SAGE_ON = "rgba(93,202,165,0.32)";
const SAGE_OFF = "rgba(93,202,165,0)";
const TEAL_ON = "rgba(29,158,117,0.34)";
const TEAL_OFF = "rgba(29,158,117,0)";

export function ForestBackground({ children, style }: Props) {
  // Light status bar text on the dark green. Set on focus (not by mounting a
  // <StatusBar>): tab screens stay mounted, so a mounted-but-hidden AI tab
  // would otherwise keep winning over the light tabs. A transparent modal
  // over this screen sets nothing, so the style stays put under its scrim.
  useFocusEffect(
    useCallback(() => {
      StatusBar.setStyle("light", true);
    }, [])
  );

  const drift = useSharedValue(0);
  const drift2 = useSharedValue(0);
  const pulse = useSharedValue(0);

  useEffect(() => {
    drift.value = withRepeat(
      withTiming(1, { duration: 18000, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
    drift2.value = withRepeat(
      withTiming(1, { duration: 24000, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
    pulse.value = withRepeat(
      withTiming(1, { duration: 8000, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
  }, [drift, drift2, pulse]);

  const sageGlowStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -100 + drift.value * 200 },
      { translateY: -80 + drift.value * 160 },
    ],
    opacity: 0.85 + pulse.value * 0.15,
  }));

  const tealGlowStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: 100 - drift2.value * 200 },
      { translateY: -40 + drift2.value * 180 },
    ],
    opacity: 0.85 + (1 - pulse.value) * 0.15,
  }));

  // Oversized so translation never reveals an edge. Negative inset on all sides
  // by 50% means the overlay spans 200%×200% and can drift ±50% without seams.
  const oversized = { position: "absolute" as const, top: "-50%" as const, left: "-50%" as const, right: "-50%" as const, bottom: "-50%" as const };

  return (
    <View style={[styles.root, style]}>
      <LinearGradient
        colors={["#063b31", "#04342C", "#022a23"]}
        locations={[0, 0.45, 1]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Animated.View style={[oversized, sageGlowStyle]}>
          <LinearGradient
            colors={[SAGE_ON, SAGE_OFF]}
            start={{ x: 0.2, y: 0.15 }}
            end={{ x: 0.85, y: 0.9 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
        <Animated.View style={[oversized, tealGlowStyle]}>
          <LinearGradient
            colors={[TEAL_ON, TEAL_OFF]}
            start={{ x: 0.85, y: 0.2 }}
            end={{ x: 0.2, y: 0.95 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#04342C", overflow: "hidden" },
});
