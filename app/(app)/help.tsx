// Help & support: contact, privacy / terms links, medical disclaimer.
import { useRouter } from "expo-router";
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LightBackground } from "../../src/components/layout/LightBackground";
import { NavHeader } from "../../src/components/layout/NavHeader";
import { Icon, type IconName } from "../../src/components/primitives/Icon";
import { color, font } from "../../src/theme/tokens";

type Item = { icon: IconName; label: string; sub: string; onPress?: () => void };

const SUPPORT_EMAIL = "support@simplicare.com";

// Open a new mail draft; with no mail app set up, show the address instead of
// silently doing nothing. openURL rejects when nothing can handle the link.
// (canOpenURL isn't used: on iOS it reports false for `mailto` unless the
// scheme is declared in LSApplicationQueriesSchemes, even when Mail exists.)
async function contactSupport() {
  try {
    await Linking.openURL(`mailto:${SUPPORT_EMAIL}`);
  } catch {
    Alert.alert("Email support", `No mail app is set up on this device. Write to us at ${SUPPORT_EMAIL}.`);
  }
}

export default function HelpSupportScreen() {
  const router = useRouter();

  const items: Item[] = [
    {
      icon: "Mail",
      label: "Contact support",
      sub: SUPPORT_EMAIL,
      onPress: contactSupport,
    },
    {
      icon: "Shield",
      label: "Privacy policy",
      sub: "How we handle your data",
      onPress: () => router.push("/(app)/privacy" as never),
    },
    {
      icon: "Info",
      label: "Terms of service",
      sub: "The rules for using SimpliCare",
      onPress: () => router.push("/(app)/terms" as never),
    },
    {
      icon: "Info",
      label: "Medical disclaimer",
      sub: "Informational only — not medical advice. Consult your provider.",
    },
  ];

  return (
    <LightBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 56 }}>
          <NavHeader title="Help & support" onBack={() => router.back()} />

          <Text style={{ fontFamily: font.serif, fontSize: 30, color: color.ink, marginTop: 8 }}>
            We&apos;re here to help.
          </Text>

          <View style={[styles.card, { marginTop: 18 }]}>
            {items.map((it, i) => (
              <Pressable
                key={it.label}
                onPress={it.onPress}
                disabled={!it.onPress}
                accessibilityRole={it.onPress ? "button" : undefined}
                style={({ pressed }) => [
                  styles.row,
                  i !== items.length - 1 && styles.rowDivider,
                  { opacity: pressed && it.onPress ? 0.7 : 1 },
                ]}
              >
                <View style={styles.iconBox}>
                  <Icon name={it.icon} size={20} color={color.teal} strokeWidth={1.8} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: font.medium, fontSize: 15, color: color.ink }}>
                    {it.label}
                  </Text>
                  <Text
                    style={{
                      fontFamily: font.regular,
                      fontSize: 13,
                      color: color.gray,
                      marginTop: 2,
                    }}
                  >
                    {it.sub}
                  </Text>
                </View>
                {it.onPress ? <Icon name="ChevronRight" size={18} color="#C9C8C2" /> : null}
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>
    </LightBackground>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: color.hairline,
    paddingHorizontal: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 4,
    gap: 14,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.06)",
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: color.pale,
    alignItems: "center",
    justifyContent: "center",
  },
});
