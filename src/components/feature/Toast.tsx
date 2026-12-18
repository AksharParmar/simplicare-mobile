// App-wide floating toast: a compact glass pill that rises in near the bottom
// of the screen, sits for a moment, then sinks away. Replaces the status lines
// that used to render at the bottom of long scroll views (often off-screen when
// they appeared).
//
// Placement: bottom, not top. A top pill had to sit under the status bar /
// Dynamic Island, right where every screen's NavHeader (back button + title)
// lives, so it covered them. Down here it floats just above the tab bar on the
// tab screens, above the home indicator elsewhere, and above the keyboard when
// one is open. It never takes touches.
//
// Motion is driven by a shared value rather than entering/exiting layout
// animations: those started from the wrong frame on the first render (the pill
// flashed mid-screen, then jumped) and fought animated styles over `opacity`.
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AccessibilityInfo, Keyboard, Platform, Text, View } from "react-native";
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
import { haptic } from "../../utils/haptics";
import { GlassCard } from "../primitives/GlassCard";
import { Icon } from "../primitives/Icon";

type Kind = "info" | "error";
type ToastFn = (kind: Kind, msg: string) => void;

const VISIBLE_MS = 2400;
// Space between the pill and whatever it floats above.
const GAP = 12;
// How far below its resting spot the pill starts / ends.
const RISE = 18;

const ToastContext = createContext<ToastFn>(() => {});

export function useToast(): ToastFn {
  return useContext(ToastContext);
}

// Height reserved at the bottom by the floating tab bar while it's on screen
// (0 otherwise), so toasts clear it. Set by FloatingTabBar.
let bottomClearance = 0;
const clearanceListeners = new Set<() => void>();

function subscribeClearance(listener: () => void) {
  clearanceListeners.add(listener);
  return () => {
    clearanceListeners.delete(listener);
  };
}

function getClearance() {
  return bottomClearance;
}

export function setToastBottomClearance(px: number): void {
  if (px === bottomClearance) return;
  bottomClearance = px;
  clearanceListeners.forEach((l) => l());
}

function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", (e) =>
      setHeight(e.endCoordinates.height)
    );
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () =>
      setHeight(0)
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const clearance = useSyncExternalStore(subscribeClearance, getClearance, getClearance);
  const keyboard = useKeyboardHeight();
  const [toast, setToast] = useState<{ id: number; kind: Kind; msg: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextId = useRef(0);
  // 0 = hidden (below its spot, transparent), 1 = resting.
  const progress = useSharedValue(0);

  // Unmount only the toast that just finished leaving, not a newer one.
  const clear = useCallback((id: number) => {
    setToast((t) => (t && t.id === id ? null : t));
  }, []);

  const show = useCallback<ToastFn>(
    (kind, msg) => {
      if (kind === "error") haptic.error();
      if (timer.current) clearTimeout(timer.current);
      nextId.current += 1;
      const id = nextId.current;
      setToast({ id, kind, msg });
      // VoiceOver ignores live regions; Android reads the one below.
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(msg);
      // (Re)play the entrance from the bottom, even if a toast is showing.
      progress.set(0);
      progress.set(withSpring(1, spring.sheet));
      timer.current = setTimeout(() => {
        progress.set(
          withTiming(0, timing.exit, (done) => {
            if (done) scheduleOnRN(clear, id);
          })
        );
      }, VISIBLE_MS);
    },
    [clear, progress]
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const pillStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: interpolate(p, [0, 0.6], [0, 1], Extrapolation.CLAMP),
      transform: [{ translateY: (1 - p) * RISE }, { scale: 0.96 + 0.04 * p }],
    };
  });

  const value = useMemo(() => show, [show]);

  const bottom = keyboard > 0 ? keyboard + GAP : Math.max(insets.bottom, clearance) + GAP;

  return (
    <ToastContext.Provider value={value}>
      {children}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: 16,
          right: 16,
          bottom,
          alignItems: "center",
          zIndex: 1000,
          elevation: 1000,
        }}
      >
        {toast ? (
          <Animated.View
            style={pillStyle}
            accessibilityLiveRegion="polite"
            accessibilityRole="alert"
          >
            <GlassCard
              variant="glassLight"
              borderRadius={999}
              intensity={60}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingVertical: 10,
                paddingHorizontal: 16,
              }}
            >
              <Icon
                name={toast.kind === "error" ? "Info" : "Check"}
                size={16}
                color={toast.kind === "error" ? color.danger : color.teal}
                strokeWidth={2.2}
              />
              <Text
                style={{
                  fontFamily: font.medium,
                  fontSize: 14,
                  color: toast.kind === "error" ? color.danger : color.forest,
                  flexShrink: 1,
                }}
                numberOfLines={2}
              >
                {toast.msg}
              </Text>
            </GlassCard>
          </Animated.View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}
