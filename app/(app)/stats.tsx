// Adherence statistics.
import { useRouter } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { LightBackground } from "../../src/components/layout/LightBackground";
import { NavHeader } from "../../src/components/layout/NavHeader";
import { Icon } from "../../src/components/primitives/Icon";
import { color, font } from "../../src/theme/tokens";

export default function StatsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: insets.bottom + 32 }}>
          <NavHeader title="Streak & stats" onBack={() => router.back()} />

          <View style={{ alignItems: "center", marginTop: 40, gap: 12 }}>
            <View
              style={{
                width: 72,
                height: 72,
                borderRadius: 36,
                backgroundColor: color.pale,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="Flame" size={32} color={color.teal} />
            </View>
            <Text style={{ fontFamily: font.serif, fontSize: 30, color: color.ink, textAlign: "center" }}>
              Coming soon.
            </Text>
            <Text
              style={{
                fontFamily: font.regular,
                fontSize: 15,
                color: color.gray,
                textAlign: "center",
                marginTop: 6,
                lineHeight: 22,
                maxWidth: 280,
              }}
            >
              Streaks, best runs, and weekly stats are on the way. For now you can see your adherence calendar.
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </LightBackground>
  );
}
