// Compact frosted pill for the dark (forest) screens. `light` is the bright
// primary, `glass` the translucent secondary. Both carry a top specular
// highlight, spring down while held (with a brightening sheen), and `shimmer`
// sweeps a soft band of light across the pill every few seconds to draw the eye.
// Used for every action on the signed-out screens (splash, sign-in, sign-up).
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { type ReactNode, useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { usePressScale } from "../../hooks/usePressScale";
import { timing } from "../../theme/motion";
import { color, font, radius } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const HEIGHT = 46;
const BAND = 90;

type Props = {
  children: ReactNode;
  onPress?: () => void;
  tone?: "light" | "glass";
  shimmer?: boolean;
  leftIcon?: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
};

export function GlassPill({
  children,
  onPress,
  tone = "glass",
  shimmer = false,
  leftIcon,
  loading = false,
  disabled = false,
  style,
}: Props) {
  const light = tone === "light";
  const isDisabled = disabled || loading;
  const labelColor = light ? color.forest : "#FFFFFF";
  const reduceMotion = useReducedMotion();
  const press = usePressScale(0.96);
  const pressed = useSharedValue(0);
  const sweep = useSharedValue(0);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (!shimmer || reduceMotion || !width) return;
    sweep.set(
      withRepeat(
        withSequence(
          withDelay(2800, withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.cubic) })),
          withTiming(0, { duration: 0 })
        ),
        -1
      )
    );
  }, [shimmer, reduceMotion, width, sweep]);

  const sheenStyle = useAnimatedStyle(() => ({ opacity: pressed.value }));
  const sweepStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -BAND + sweep.value * (width + BAND * 2) }, { rotate: "18deg" }],
  }));

  return (
    <AnimatedPressable
      onPress={() => {
        haptic.light();
        onPress?.();
      }}
      onPressIn={() => {
        press.onPressIn();
        pressed.set(withTiming(1, timing.fast));
      }}
      onPressOut={() => {
        press.onPressOut();
        pressed.set(withTiming(0, timing.base));
      }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[
        styles.shell,
        light ? styles.lightShadow : null,
        { opacity: disabled && !loading ? 0.5 : 1 },
        style,
        press.style,
      ]}
    >
      <View style={[StyleSheet.absoluteFill, styles.clip]}>
        {/* Real blur on iOS; Android's BlurView ignores rounded clipping, so it
            gets a slightly denser translucent fill instead. */}
        {!light && Platform.OS === "ios" ? (
          <BlurView intensity={36} tint="dark" style={StyleSheet.absoluteFill} />
        ) : null}
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: light
                ? "rgba(255,255,255,0.94)"
                : Platform.OS === "ios"
                  ? "rgba(255,255,255,0.10)"
                  : "rgba(255,255,255,0.14)",
            },
          ]}
        />
        {/* Specular highlight on the upper half. */}
        <LinearGradient
          colors={light ? ["#FFFFFF", "rgba(255,255,255,0)"] : ["rgba(255,255,255,0.26)", "rgba(255,255,255,0)"]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 0.6 }}
          style={StyleSheet.absoluteFill}
        />
        {shimmer ? (
          <Animated.View style={[styles.band, sweepStyle]} pointerEvents="none">
            <LinearGradient
              colors={
                light
                  ? ["rgba(93,202,165,0)", "rgba(93,202,165,0.28)", "rgba(93,202,165,0)"]
                  : ["rgba(255,255,255,0)", "rgba(255,255,255,0.22)", "rgba(255,255,255,0)"]
              }
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        ) : null}
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: light ? "rgba(4,52,44,0.06)" : "rgba(255,255,255,0.12)" },
            sheenStyle,
          ]}
        />
      </View>
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.clip,
          { borderWidth: StyleSheet.hairlineWidth * 2, borderColor: light ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.28)" },
        ]}
      />
      {loading ? (
        <ActivityIndicator color={labelColor} />
      ) : (
        <>
          {leftIcon ? <View>{leftIcon}</View> : null}
          <Text style={{ fontFamily: font.medium, fontSize: 15, color: labelColor }}>{children}</Text>
        </>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  shell: {
    height: HEIGHT,
    borderRadius: radius.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 20,
  },
  clip: { borderRadius: radius.pill, overflow: "hidden" },
  lightShadow: {
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
    backgroundColor: Platform.OS === "android" ? "rgba(255,255,255,0.94)" : undefined,
  },
  band: { position: "absolute", top: -HEIGHT, bottom: -HEIGHT, width: BAND },
});
