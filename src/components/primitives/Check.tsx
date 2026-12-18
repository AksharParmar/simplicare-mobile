import { useEffect, useRef } from "react";
import { Pressable, View } from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
} from "react-native-reanimated";
import { spring } from "../../theme/motion";
import { color } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { Icon } from "./Icon";

type Props = {
  done: boolean;
  onPress?: () => void;
  size?: number;
  accent?: string;
  // What's being checked off, e.g. "Metformin 8:00 AM" (read with the state).
  accessibilityLabel?: string;
};

export function Check({
  done,
  onPress,
  size = 26,
  accent = color.teal,
  accessibilityLabel,
}: Props) {
  const fill = useSharedValue(done ? 1 : 0);
  const pop = useSharedValue(1);
  const mounted = useRef(false);

  useEffect(() => {
    fill.set(withSpring(done ? 1 : 0, spring.snappy));
    // Only celebrate real changes, not the initial render.
    if (mounted.current && done) {
      pop.set(withSequence(withSpring(1.18, spring.pop), withSpring(1, spring.release)));
    }
    mounted.current = true;
  }, [done, fill, pop]);

  const ringStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(fill.value, [0, 1], ["rgba(225,245,238,0)", color.pale]),
    transform: [{ scale: pop.value }],
  }));
  const markStyle = useAnimatedStyle(() => ({
    opacity: fill.value,
    transform: [{ scale: 0.4 + 0.6 * fill.value }],
  }));

  const circle = (
    <Animated.View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 1.5,
          borderColor: accent,
          alignItems: "center",
          justifyContent: "center",
        },
        ringStyle,
      ]}
    >
      <Animated.View style={markStyle}>
        <Icon name="Check" size={Math.round(size * 0.55)} color={accent} strokeWidth={2.6} />
      </Animated.View>
    </Animated.View>
  );

  if (!onPress) {
    return (
      <View
        accessible={!!accessibilityLabel}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ checked: done }}
      >
        {circle}
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => {
        if (done) haptic.light();
        else haptic.success();
        onPress();
      }}
      hitSlop={10}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={accessibilityLabel}
    >
      {circle}
    </Pressable>
  );
}
