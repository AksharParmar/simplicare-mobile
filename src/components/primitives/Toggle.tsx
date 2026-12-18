import { useEffect } from "react";
import { Pressable } from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { spring } from "../../theme/motion";
import { color } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";

type Props = {
  value: boolean;
  onValueChange: (next: boolean) => void;
  accent?: string;
  disabled?: boolean;
};

const TRACK_W = 48;
const THUMB = 22;
const PAD = 3;
const OFF = "#D3D1C7";

export function Toggle({ value, onValueChange, accent = color.teal, disabled }: Props) {
  const on = useSharedValue(value ? 1 : 0);
  const held = useSharedValue(0);

  useEffect(() => {
    on.set(withSpring(value ? 1 : 0, spring.snappy));
  }, [value, on]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.value, [0, 1], [OFF, accent]),
  }));

  // iOS-style squish: the thumb stretches while held, growing toward the
  // side it will travel to.
  const thumbStyle = useAnimatedStyle(() => {
    const stretch = held.value * 6;
    const travel = TRACK_W - PAD * 2 - THUMB;
    return {
      width: THUMB + stretch,
      transform: [{ translateX: on.value * (travel - stretch) }],
    };
  });

  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        haptic.selection();
        onValueChange(!value);
      }}
      onPressIn={() => {
        if (!disabled) held.set(withSpring(1, spring.snappy));
      }}
      onPressOut={() => {
        held.set(withSpring(0, spring.snappy));
      }}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <Animated.View
        style={[
          { width: TRACK_W, height: 28, borderRadius: 999, padding: PAD },
          trackStyle,
        ]}
      >
        <Animated.View
          style={[
            {
              height: THUMB,
              borderRadius: THUMB / 2,
              backgroundColor: "#fff",
              shadowColor: "#000",
              shadowOpacity: 0.2,
              shadowRadius: 3,
              shadowOffset: { width: 0, height: 1 },
              elevation: 2,
            },
            thumbStyle,
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}
