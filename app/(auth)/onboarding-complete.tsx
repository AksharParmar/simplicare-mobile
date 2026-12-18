// Post-sign-up confirmation screen -> Home.
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { requestPermissions } from "../../lib/notifications";
import { ForestBackground } from "../../src/components/layout/ForestBackground";
import { Button } from "../../src/components/primitives/Button";
import { Icon } from "../../src/components/primitives/Icon";
import { Pill } from "../../src/components/primitives/Pill";
import { spring, timing } from "../../src/theme/motion";
import { color, font } from "../../src/theme/tokens";
import { haptic } from "../../src/utils/haptics";

// The check pops in first; copy and the button follow a beat apart.
const POP_DELAY = 180;
const enter = (i: number) => FadeInDown.duration(520).delay(POP_DELAY + 160 + i * 100);

export default function OnboardingComplete() {
  const router = useRouter();
  const params = useLocalSearchParams<{ migrated?: string }>();
  const migrated = Number(params.migrated ?? "0");
  const [continuing, setContinuing] = useState(false);

  // Celebratory check: springs up from nothing with a small overshoot, with a
  // success haptic timed to land with it.
  const pop = useSharedValue(0);
  useEffect(() => {
    pop.value = withDelay(POP_DELAY, withSpring(1, spring.pop));
    const t = setTimeout(() => haptic.success(), POP_DELAY + 60);
    return () => clearTimeout(t);
  }, [pop]);
  const checkStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, pop.value * 1.5),
    transform: [{ scale: pop.value }],
  }));
  // A soft halo that fades in behind the check once it has landed.
  const halo = useSharedValue(0);
  useEffect(() => {
    halo.value = withDelay(POP_DELAY + 120, withTiming(1, { ...timing.base, duration: 420 }));
  }, [halo]);
  const haloStyle = useAnimatedStyle(() => ({
    opacity: halo.value,
    transform: [{ scale: 0.85 + halo.value * 0.15 }],
  }));

  const onContinue = async () => {
    setContinuing(true);
    try {
      // Best moment to ask for notifications — the user just opted into the app.
      await requestPermissions();
    } finally {
      setContinuing(false);
      router.replace("/(app)/home" as never);
    }
  };

  return (
    <ForestBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={{ flex: 1, paddingHorizontal: 26, paddingBottom: 32, justifyContent: "space-between" }}>
          <View style={{ flex: 1, justifyContent: "center" }}>
            <View style={{ width: 72, height: 72, marginBottom: 28 }}>
              <Animated.View
                style={[
                  {
                    position: "absolute",
                    top: -10,
                    left: -10,
                    right: -10,
                    bottom: -10,
                    borderRadius: 999,
                    backgroundColor: color.whiteAlpha.a14,
                  },
                  haloStyle,
                ]}
              />
              <Animated.View
                style={[
                  {
                    width: 72,
                    height: 72,
                    borderRadius: 36,
                    backgroundColor: color.sage,
                    alignItems: "center",
                    justifyContent: "center",
                  },
                  checkStyle,
                ]}
              >
                <Icon name="Check" size={36} color="#fff" strokeWidth={2.4} />
              </Animated.View>
            </View>
            <Animated.Text
              entering={enter(0)}
              style={{
                fontFamily: font.serif,
                fontSize: 48,
                color: "#fff",
                lineHeight: 52,
              }}
            >
              You&apos;re all{"\n"}
              <Text style={{ fontFamily: font.serifItalic, color: color.sage }}>set</Text>.
            </Animated.Text>
            <Animated.Text
              entering={enter(1)}
              style={{
                fontFamily: font.light,
                fontSize: 17,
                color: color.whiteAlpha.a72,
                marginTop: 14,
              }}
            >
              Let&apos;s add your first medication.
            </Animated.Text>

            {migrated > 0 ? (
              <Animated.View entering={enter(2)} style={{ marginTop: 22, alignSelf: "flex-start" }}>
                <Pill tone="glass">
                  Brought {migrated} medication{migrated === 1 ? "" : "s"} with you
                </Pill>
              </Animated.View>
            ) : null}
          </View>
          <Animated.View entering={enter(3)}>
            <Button onPress={onContinue} loading={continuing}>
              Go to my medications
            </Button>
          </Animated.View>
        </View>
      </SafeAreaView>
    </ForestBackground>
  );
}
