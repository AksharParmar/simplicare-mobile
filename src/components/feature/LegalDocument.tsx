// Shared reader for the privacy policy and terms of service. Rendered by both
// the signed-in (app) routes and the signed-out (auth) routes, since NavGate
// keeps each group's users out of the other.
import { useRouter } from "expo-router";
import { ScrollView, View } from "react-native";
import Markdown from "react-native-markdown-display";
import { SafeAreaView } from "react-native-safe-area-context";
import { color, font } from "../../theme/tokens";
import { LightBackground } from "../layout/LightBackground";
import { NavHeader } from "../layout/NavHeader";

const MD = {
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 23, color: color.ink },
  heading1: { fontFamily: font.serif, fontSize: 28, color: color.ink, marginBottom: 8, marginTop: 8 },
  heading2: { fontFamily: font.medium, fontSize: 18, color: color.ink, marginTop: 22, marginBottom: 6 },
  paragraph: { marginTop: 0, marginBottom: 12, color: color.ink },
  strong: { fontFamily: font.medium, color: color.ink },
  bullet_list: { marginBottom: 8 },
  list_item: { marginVertical: 3, color: color.ink },
  link: { color: color.teal },
};

export function LegalDocument({ title, markdown }: { title: string; markdown: string }) {
  const router = useRouter();
  return (
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <View style={{ paddingHorizontal: 24, paddingTop: 8 }}>
          <NavHeader title={title} onBack={() => router.back()} />
        </View>
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 60 }}
          showsVerticalScrollIndicator={false}
        >
          <Markdown style={MD}>{markdown}</Markdown>
        </ScrollView>
      </SafeAreaView>
    </LightBackground>
  );
}
