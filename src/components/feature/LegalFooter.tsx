// Privacy / Terms links pinned to the bottom of the signed-out screens.
// `consent` swaps the quiet two-link row for an "agree by continuing" sentence
// on the screens where continuing actually starts using the app.
import { useRouter } from "expo-router";
import { Pressable, Text, View, type ViewStyle } from "react-native";
import { color, font } from "../../theme/tokens";

type Props = { consent?: boolean; style?: ViewStyle };

export function LegalFooter({ consent = false, style }: Props) {
  const router = useRouter();
  const openPrivacy = () => router.push("/(auth)/privacy" as never);
  const openTerms = () => router.push("/(auth)/terms" as never);

  if (consent) {
    return (
      <View style={style}>
        <Text
          style={{
            fontFamily: font.regular,
            fontSize: 12,
            lineHeight: 18,
            color: color.whiteAlpha.a60,
            textAlign: "center",
          }}
        >
          By continuing, you agree to our{" "}
          <Text
            onPress={openTerms}
            accessibilityRole="link"
            style={{ fontFamily: font.medium, color: color.whiteAlpha.a80 }}
          >
            Terms of Service
          </Text>{" "}
          and{" "}
          <Text
            onPress={openPrivacy}
            accessibilityRole="link"
            style={{ fontFamily: font.medium, color: color.whiteAlpha.a80 }}
          >
            Privacy Policy
          </Text>
          .
        </Text>
      </View>
    );
  }

  return (
    <View style={[{ flexDirection: "row", justifyContent: "center", gap: 28 }, style]}>
      {(
        [
          ["Privacy policy", openPrivacy],
          ["Terms of service", openTerms],
        ] as const
      ).map(([label, onPress]) => (
        <Pressable key={label} onPress={onPress} hitSlop={10} accessibilityRole="link">
          <Text style={{ fontFamily: font.regular, fontSize: 12.5, color: color.whiteAlpha.a60 }}>
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
