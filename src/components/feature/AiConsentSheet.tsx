// One-time "share with the AI?" sheet (App Store Guideline 5.1.2(i)). Shown
// before the first assistant message or label scan leaves the device; the
// caller stores the answer via src/utils/ai-consent.
//
// In-screen (not a route) so the screen underneath, and whatever the user
// typed, stays put. Dismissing via the backdrop or back button records no
// decision and sends nothing.
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { spring, timing } from "../../theme/motion";
import { color, font } from "../../theme/tokens";
import { SheetGrabber } from "../layout/AnimatedModal";
import { Button } from "../primitives/Button";
import { Icon, type IconName } from "../primitives/Icon";

type Props = {
  visible: boolean;
  // Which feature asked; its line is listed first.
  purpose: "chat" | "scan";
  onAllow: () => void;
  onDecline: () => void;
  // Backdrop / back button: closes without recording a choice.
  onClose: () => void;
  // After the exit animation, once the Modal is gone. Use it to present
  // something native (e.g. the photo picker) that can't open over a Modal.
  onHidden?: () => void;
};

const OFFSCREEN = 600;

const CHAT_ITEMS: { icon: IconName; text: string }[] = [
  { icon: "MessageSquare", text: "Your question and the chat so far" },
  { icon: "Pill", text: "Your medication and supplement list: names, doses, and schedule" },
];
const SCAN_ITEM: { icon: IconName; text: string } = {
  icon: "Camera",
  text: "Label photos you scan",
};

export function AiConsentSheet({ visible, purpose, onAllow, onDecline, onClose, onHidden }: Props) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [mounted, setMounted] = useState(visible);
  // Mount in the same render `visible` flips on, so the slide-in starts at once.
  if (visible && !mounted) setMounted(true);

  const progress = useSharedValue(0);
  const visibleRef = useRef(visible);
  const onHiddenRef = useRef(onHidden);
  useEffect(() => {
    onHiddenRef.current = onHidden;
  }, [onHidden]);

  const finishClose = useCallback(() => {
    // A reopen may have raced the exit animation — only unmount if still closed.
    if (visibleRef.current) return;
    setMounted(false);
    onHiddenRef.current?.();
  }, []);

  useEffect(() => {
    visibleRef.current = visible;
    if (visible) {
      progress.set(withSpring(1, spring.sheet));
    } else {
      progress.set(
        withTiming(0, timing.exit, (finished) => {
          if (finished) scheduleOnRN(finishClose);
        })
      );
    }
  }, [visible, progress, finishClose]);

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0, 1], [0, 1], Extrapolation.CLAMP),
  }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.get()) * OFFSCREEN }],
  }));

  const items = purpose === "scan" ? [SCAN_ITEM, ...CHAT_ITEMS] : [...CHAT_ITEMS, SCAN_ITEM];

  const openPrivacy = () => {
    onClose();
    router.push("/(app)/privacy" as never);
  };

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: color.forestScrim }, scrimStyle]}
        >
          <Pressable
            style={{ flex: 1 }}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
          />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          style={[styles.sheet, { paddingBottom: insets.bottom + 18 }, sheetStyle]}
        >
          <SheetGrabber />
          <View style={styles.badge}>
            <Icon name="Shield" size={22} color={color.teal} />
          </View>
          <Text style={styles.title} accessibilityRole="header">
            Share with the AI?
          </Text>
          <Text style={styles.body}>
            To answer, SimpliCare sends a few things to Claude, an AI made by Anthropic, through our
            server:
          </Text>

          <View style={{ gap: 10, marginTop: 14 }}>
            {items.map((it) => (
              <View key={it.text} style={styles.row}>
                <View style={styles.rowIcon}>
                  <Icon name={it.icon} size={15} color={color.teal} />
                </View>
                <Text style={styles.rowText}>{it.text}</Text>
              </View>
            ))}
          </View>

          <Text style={[styles.body, { marginTop: 16 }]}>
            Anthropic doesn’t use it to train its models. It’s optional. Reminders, tracking, and the rest of the app work without it, and you can
            change your mind anytime in You → AI data sharing.
          </Text>
          <Pressable onPress={openPrivacy} hitSlop={8} style={{ alignSelf: "flex-start", marginTop: 8 }}>
            <Text style={styles.link}>Read our privacy policy</Text>
          </Pressable>

          <View style={{ marginTop: 22, gap: 4 }}>
            <Button onPress={onAllow}>Allow</Button>
            <Pressable
              onPress={onDecline}
              hitSlop={8}
              accessibilityRole="button"
              style={{ alignItems: "center", paddingVertical: 12 }}
            >
              <Text style={styles.secondary}>Not now</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: color.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 10,
  },
  badge: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: color.pale,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  title: { fontFamily: font.serif, fontSize: 28, color: color.ink },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: color.gray, marginTop: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  rowIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: color.pale,
    alignItems: "center",
    justifyContent: "center",
  },
  rowText: { flex: 1, fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: color.ink },
  link: { fontFamily: font.medium, fontSize: 14, color: color.teal },
  secondary: { fontFamily: font.medium, fontSize: 15, color: color.gray },
});
