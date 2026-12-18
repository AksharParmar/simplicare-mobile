// Camera to scan a prescription label (cloud-only; gated for guests).
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../../lib/auth-context";
import { AiConsentSheet } from "../../../src/components/feature/AiConsentSheet";
import { CloudGate } from "../../../src/components/feature/CloudGate";
import { VerifyEmailGate } from "../../../src/components/feature/VerifyEmailGate";
import { LightBackground } from "../../../src/components/layout/LightBackground";
import { NavHeader } from "../../../src/components/layout/NavHeader";
import { Button } from "../../../src/components/primitives/Button";
import { Icon } from "../../../src/components/primitives/Icon";
import { Pill } from "../../../src/components/primitives/Pill";
import { usePressScale } from "../../../src/hooks/usePressScale";
import { color, font } from "../../../src/theme/tokens";
import {
  type AiConsent,
  getAiConsent,
  peekAiConsent,
  setAiConsent,
  subscribeAiConsent,
} from "../../../src/utils/ai-consent";
import { haptic } from "../../../src/utils/haptics";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const CORNER_SIZE = 32;
const CORNER_BORDER = 3;

function Corner({ pos }: { pos: "tl" | "tr" | "bl" | "br" }) {
  const base: Record<string, number | string | undefined> = {
    position: "absolute",
    width: CORNER_SIZE,
    height: CORNER_SIZE,
    borderColor: color.teal,
  };
  if (pos === "tl") {
    base.top = 0;
    base.left = 0;
    base.borderTopWidth = CORNER_BORDER;
    base.borderLeftWidth = CORNER_BORDER;
    base.borderTopLeftRadius = 12;
  }
  if (pos === "tr") {
    base.top = 0;
    base.right = 0;
    base.borderTopWidth = CORNER_BORDER;
    base.borderRightWidth = CORNER_BORDER;
    base.borderTopRightRadius = 12;
  }
  if (pos === "bl") {
    base.bottom = 0;
    base.left = 0;
    base.borderBottomWidth = CORNER_BORDER;
    base.borderLeftWidth = CORNER_BORDER;
    base.borderBottomLeftRadius = 12;
  }
  if (pos === "br") {
    base.bottom = 0;
    base.right = 0;
    base.borderBottomWidth = CORNER_BORDER;
    base.borderRightWidth = CORNER_BORDER;
    base.borderBottomRightRadius = 12;
  }
  return <View style={base as never} />;
}

// Light status bar text over the live (black) camera. Rendered only in the
// camera branch, so the gates (light backgrounds) keep their dark text.
function LightStatusBar() {
  useFocusEffect(
    useCallback(() => {
      StatusBar.setStyle("light", true);
    }, [])
  );
  return null;
}

export default function ScanScreen() {
  const router = useRouter();
  const { user, isLocal } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [capturing, setCapturing] = useState(false);
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const shutterPress = usePressScale(0.92);

  // The label photo goes to the AI, so nothing is captured or uploaded until
  // the user allows it (App Store 5.1.2(i)).
  const [consent, setConsent] = useState<AiConsent | undefined>(peekAiConsent);
  const [consentOpen, setConsentOpen] = useState(false);
  const pendingRef = useRef<"capture" | "upload" | null>(null);
  // Set on "Allow"; runs once the sheet has fully closed (the photo picker
  // can't present over a dismissing Modal on iOS).
  const allowedActionRef = useRef<"capture" | "upload" | null>(null);
  useEffect(() => {
    getAiConsent()
      .then(setConsent)
      .catch(() => setConsent("unset"));
    return subscribeAiConsent(setConsent);
  }, []);

  // The frame slowly "breathes" so the viewfinder reads as live and waiting.
  // An infinite loop is exactly what Reduce Motion asks us not to do, so it
  // stays still there.
  const breath = useSharedValue(0);
  const cameraReady = Boolean(permission?.granted);
  useEffect(() => {
    if (!cameraReady) return;
    if (reduceMotion) {
      breath.value = 1;
      return;
    }
    breath.value = withRepeat(
      withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
    return () => cancelAnimation(breath);
  }, [breath, reduceMotion, cameraReady]);
  const frameStyle = useAnimatedStyle(() => ({
    opacity: 0.72 + breath.value * 0.28,
    transform: [{ scale: 1 + breath.value * 0.025 }],
  }));

  // Shutter flash: a quick white wash over the preview on capture.
  const flash = useSharedValue(0);
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));

  // True when the action may go ahead now; otherwise opens the consent sheet
  // and remembers the action for "Allow".
  const ensureConsent = async (action: "capture" | "upload") => {
    const current = consent ?? (await getAiConsent().catch(() => "unset" as const));
    if (current === "granted") return true;
    pendingRef.current = action;
    setConsentOpen(true);
    return false;
  };

  const allowAi = () => {
    setConsentOpen(false);
    setAiConsent(true).catch(() => {});
    allowedActionRef.current = pendingRef.current;
    pendingRef.current = null;
  };

  const onConsentHidden = () => {
    const action = allowedActionRef.current;
    allowedActionRef.current = null;
    if (action === "capture") capture();
    else if (action === "upload") upload();
  };

  const declineAi = () => {
    setConsentOpen(false);
    pendingRef.current = null;
    setAiConsent(false).catch(() => {});
  };

  const closeConsent = () => {
    setConsentOpen(false);
    pendingRef.current = null;
  };

  const onCapture = async () => {
    if (!cameraRef.current || capturing) return;
    if (await ensureConsent("capture")) capture();
  };

  const capture = async () => {
    if (!cameraRef.current || capturing) return;
    haptic.medium();
    flash.set(
      withSequence(
        withTiming(0.8, { duration: 60, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 190, easing: Easing.in(Easing.quad) })
      )
    );
    setCapturing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.75,
        skipProcessing: false,
      });
      if (photo?.uri) {
        router.push(`/(app)/scan/result?uri=${encodeURIComponent(photo.uri)}` as never);
      }
    } finally {
      setCapturing(false);
    }
  };

  const onUpload = async () => {
    if (await ensureConsent("upload")) upload();
  };

  const upload = async () => {
    haptic.light();
    // System photo picker — no library permission needed.
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.85,
    });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    router.push(`/(app)/scan/result?uri=${encodeURIComponent(res.assets[0].uri)}` as never);
  };

  // Guest users have no session to authorize the (authenticated) scan call —
  // prompt them to sign in before we even ask for camera permission.
  if (isLocal) {
    return (
      <LightBackground>
        <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
          <View style={{ paddingHorizontal: 24, paddingTop: 8 }}>
            <NavHeader title="Scan a label" onBack={() => router.back()} />
          </View>
          <CloudGate
            tone="light"
            feature="the scanner"
            description="Label scanning is a cloud feature. Create a free account to snap a prescription label and auto-fill the medication."
          />
        </SafeAreaView>
      </LightBackground>
    );
  }

  // Signed in but unverified — the scan function rejects these accounts.
  if (user?.kind === "cloud" && !user.emailVerified) {
    return (
      <LightBackground>
        <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
          <View style={{ paddingHorizontal: 24, paddingTop: 8 }}>
            <NavHeader title="Scan a label" onBack={() => router.back()} />
          </View>
          <VerifyEmailGate tone="light" feature="the scanner" />
        </SafeAreaView>
      </LightBackground>
    );
  }

  // No permission yet — show the request screen.
  if (!permission) {
    return (
      <LightBackground>
        <SafeAreaView style={{ flex: 1 }} />
      </LightBackground>
    );
  }

  if (!permission.granted) {
    return (
      <LightBackground>
        <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
          <View style={{ paddingHorizontal: 24, paddingTop: 8 }}>
            <NavHeader title="Scan a label" onBack={() => router.back()} />
          </View>
          <View
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 24,
              gap: 16,
            }}
          >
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
              <Icon name="Camera" size={32} color={color.teal} />
            </View>
            <Text style={{ fontFamily: font.serif, fontSize: 28, color: color.ink, textAlign: "center" }}>
              Camera permission needed.
            </Text>
            <Text
              style={{
                fontFamily: font.regular,
                fontSize: 15,
                color: color.gray,
                textAlign: "center",
                lineHeight: 22,
                maxWidth: 300,
              }}
            >
              Allow camera access so you can scan a prescription label and add the medication.
            </Text>
            <View style={{ width: "100%", maxWidth: 280, marginTop: 12 }}>
              <Button onPress={requestPermission}>Allow camera</Button>
            </View>
          </View>
        </SafeAreaView>
      </LightBackground>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <LightStatusBar />
      <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" />

      {/* Top bar */}
      <SafeAreaView edges={["top"]} style={styles.topBar}>
        <View style={{ paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable onPress={() => router.back()} hitSlop={8} style={styles.iconButton}>
            <Icon name="X" size={22} color="#fff" />
          </Pressable>
          <Pill tone="glass">Scan label</Pill>
          <View style={{ width: 38 }} />
        </View>
      </SafeAreaView>

      {/* Center viewfinder */}
      <View pointerEvents="none" style={styles.viewfinderWrap}>
        <Animated.View style={[styles.viewfinder, frameStyle]}>
          <Corner pos="tl" />
          <Corner pos="tr" />
          <Corner pos="bl" />
          <Corner pos="br" />
        </Animated.View>
        <Text style={styles.hint}>Line up the prescription label inside the frame</Text>
      </View>

      {/* Bottom controls — the screen is a full-screen push with no tab bar,
          so the shutter sits just above the home indicator, in thumb reach. */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) + 28 }]}>
        {consent === "declined" ? (
          <Pressable
            onPress={() => setConsentOpen(true)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="AI sharing is off. Review your choice."
            style={styles.consentNote}
          >
            <Icon name="Shield" size={13} color="rgba(255,255,255,0.8)" />
            <Text style={styles.consentNoteText}>
              AI sharing is off, so photos aren’t sent. <Text style={{ color: color.sage }}>Review</Text>
            </Text>
          </Pressable>
        ) : null}
        <View style={styles.controlsRow}>
          <Pressable onPress={onUpload} hitSlop={8} style={styles.sideControl}>
            <View style={styles.iconButton}>
              <Icon name="Image" size={20} color="#fff" />
            </View>
            <Text style={styles.smallLabel}>Upload</Text>
          </Pressable>

          <AnimatedPressable
            onPress={onCapture}
            onPressIn={shutterPress.onPressIn}
            onPressOut={shutterPress.onPressOut}
            disabled={capturing}
            accessibilityRole="button"
            accessibilityLabel="Take photo"
            style={[styles.captureBtn, { opacity: capturing ? 0.6 : 1 }, shutterPress.style]}
          >
            <View style={styles.captureInner} />
          </AnimatedPressable>

          <View style={styles.sideControl} />
        </View>
      </View>

      {/* Capture flash */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: "#fff" }, flashStyle]}
      />

      <AiConsentSheet
        visible={consentOpen}
        purpose="scan"
        onAllow={allowAi}
        onDecline={declineAi}
        onClose={closeConsent}
        onHidden={onConsentHidden}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 4,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(0,0,0,0.4)",
    alignItems: "center",
    justifyContent: "center",
  },
  viewfinderWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  viewfinder: {
    width: 280,
    height: 200,
    position: "relative",
  },
  hint: {
    marginTop: 24,
    fontFamily: font.regular,
    fontSize: 13,
    color: "rgba(255,255,255,0.8)",
    textAlign: "center",
    paddingHorizontal: 24,
  },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
  },
  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 40,
  },
  // Same width on both sides of the shutter so it stays dead centre.
  sideControl: {
    width: 56,
    alignItems: "center",
  },
  captureBtn: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 4,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  captureInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#fff",
  },
  consentNote: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    gap: 6,
    marginBottom: 18,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  consentNoteText: {
    fontFamily: font.regular,
    fontSize: 12,
    color: "rgba(255,255,255,0.85)",
  },
  smallLabel: {
    fontFamily: font.medium,
    fontSize: 10,
    color: "#fff",
    marginTop: 6,
  },
});
