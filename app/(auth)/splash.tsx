// Landing screen: stacked pill actions (get started / sign in / use without an
// account) under the wordmark, with the legal links pinned to the bottom.
import { useRouter } from "expo-router";
import { Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { LegalFooter } from "../../src/components/feature/LegalFooter";
import { ForestBackground } from "../../src/components/layout/ForestBackground";
import { GlassPill } from "../../src/components/primitives/GlassPill";
import { enterUp } from "../../src/theme/motion";
import { color, font } from "../../src/theme/tokens";

// Entrance choreography: wordmark settles first, then the tagline, then each
// action springs up a beat (~90ms) behind the last.
const enter = (i: number) => enterUp(i, 140);

export default function SplashScreen() {
  const router = useRouter();

  return (
    <ForestBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "flex-end", paddingHorizontal: 32 }}>
          <Animated.Text
            entering={FadeInDown.springify().damping(20).stiffness(120).delay(60)}
            style={{
              fontFamily: font.serif,
              fontSize: 60,
              color: "#fff",
              textAlign: "center",
              includeFontPadding: false,
            }}
            numberOfLines={1}
          >
            Simpli
            <Text style={{ fontFamily: font.serifItalic, color: color.sage }}>care</Text>
            <Text style={{ color: color.sage }}>.</Text>
          </Animated.Text>
          <Animated.Text
            entering={enter(1)}
            style={{
              fontFamily: font.light,
              fontSize: 17,
              color: color.whiteAlpha.a70,
              marginTop: 12,
              marginBottom: 56,
            }}
          >
            Your health, simplified.
          </Animated.Text>
        </View>

        <View style={{ paddingHorizontal: 40, paddingBottom: 22, gap: 10 }}>
          <Animated.View entering={enter(2)}>
            <GlassPill tone="light" shimmer onPress={() => router.push("/(auth)/onboarding/1" as never)}>
              Get started
            </GlassPill>
          </Animated.View>
          <Animated.View entering={enter(3)}>
            <GlassPill onPress={() => router.push("/(auth)/sign-in" as never)}>
              I already have an account
            </GlassPill>
          </Animated.View>
          <Animated.View entering={enter(4)}>
            <GlassPill onPress={() => router.push("/(auth)/local-setup" as never)}>
              Use without an account
            </GlassPill>
          </Animated.View>
          <Animated.View entering={FadeIn.duration(400).delay(640)}>
            <LegalFooter style={{ marginTop: 14 }} />
          </Animated.View>
        </View>
      </SafeAreaView>
    </ForestBackground>
  );
}
