import { useIsFocused, useRouter } from "expo-router";
import type { BottomTabBarProps } from "expo-router/tabs";
import { useEffect, useState } from "react";
import { Platform, Pressable, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  interpolateColor,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useAuth } from "../../../lib/auth-context";
import { useFocusPref } from "../../hooks/useFocusPref";
import { usePressScale } from "../../hooks/usePressScale";
import { pressScale, spring } from "../../theme/motion";
import { color, font, shadow } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { focusCopy } from "../../utils/item-kind";
import {
  type AddAction,
  defaultAddAction,
  getSavedAddAction,
  peekSavedAddAction,
  subscribeAddAction,
} from "../../utils/profile-prefs";
import { setToastBottomClearance } from "../feature/Toast";
import { GlassCard } from "../primitives/GlassCard";
import { Icon, type IconName } from "../primitives/Icon";

type TabKey = "home" | "medications" | "ai-chat" | "profile";

const TABS: { key: TabKey; label: string; icon: IconName }[] = [
  { key: "home", label: "Home", icon: "Home" },
  { key: "medications", label: "Meds", icon: "Pill" },
  { key: "ai-chat", label: "AI", icon: "Sparkles" },
  { key: "profile", label: "You", icon: "User" },
];

const BAR_HEIGHT = 74;
const FAB_SIZE = 66;
const BAR_PAD = 8;
const FAB_GAP = FAB_SIZE + 6;
const PILL_H = 54;
const PILL_INSET = 4;

// Slot i's left edge inside the bar (two tabs, the FAB gap, two tabs).
function slotX(i: number, slotW: number) {
  "worklet";
  return BAR_PAD + i * slotW + (i >= 2 ? FAB_GAP : 0);
}

// Keeps the "+" destination in memory so the press navigates immediately.
// Without an explicit choice, guests get Manual (they can't scan).
function useAddAction(): AddAction {
  const { isLocal } = useAuth();
  const [saved, setSaved] = useState<AddAction | null>(peekSavedAddAction);
  useEffect(() => {
    getSavedAddAction().then(setSaved);
    return subscribeAddAction(setSaved);
  }, []);
  return saved ?? defaultAddAction(isLocal);
}

function TabItem({
  label,
  icon,
  slot,
  pos,
  active,
  onPress,
  onLongPress,
}: {
  label: string;
  icon: IconName;
  slot: number;
  pos: SharedValue<number>;
  active: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const press = usePressScale(pressScale.icon);
  const lift = useAnimatedStyle(() => {
    const near = Math.max(0, 1 - Math.abs(pos.value - slot));
    return { transform: [{ translateY: -1.5 * near }, { scale: 1 + 0.04 * near }] };
  });
  const labelStyle = useAnimatedStyle(() => {
    const near = Math.max(0, 1 - Math.abs(pos.value - slot));
    return { color: interpolateColor(near, [0, 1], [color.gray, color.teal]) };
  });
  const tint = active ? color.teal : color.gray;

  return (
    <Animated.View style={[{ flex: 1, alignItems: "center" }, press.style]}>
      <Pressable
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        onPress={onPress}
        onLongPress={onLongPress}
        hitSlop={6}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        accessibilityLabel={label}
        style={{ alignItems: "center", justifyContent: "center", height: PILL_H, width: "100%" }}
      >
        <Animated.View style={[{ alignItems: "center", gap: 3 }, lift]}>
          <Icon name={icon} size={22} color={tint} strokeWidth={active ? 2.1 : 1.8} />
          <Animated.Text style={[{ fontFamily: font.medium, fontSize: 10 }, labelStyle]}>
            {label}
          </Animated.Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

export function FloatingTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const addAction = useAddAction();
  const fab = usePressScale(pressScale.icon);

  const focusedName = state.routes[state.index]?.name;
  const activeSlot = Math.max(
    0,
    TABS.findIndex((t) => t.key === focusedName)
  );

  // Sliding highlight pill behind the active tab.
  const [barW, setBarW] = useState(0);
  const slotW = barW > 0 ? (barW - BAR_PAD * 2 - FAB_GAP) / 4 : 0;
  const pos = useSharedValue(activeSlot);
  const width = useSharedValue(slotW);
  useEffect(() => {
    width.set(slotW);
  }, [slotW, width]);
  useEffect(() => {
    pos.set(withSpring(activeSlot, spring.snappy));
  }, [activeSlot, pos]);

  const pillStyle = useAnimatedStyle(() => {
    // Between two slots the FAB gap sits in the way; interpolate x through it.
    const lo = Math.floor(pos.value);
    const hi = Math.min(3, lo + 1);
    const t = pos.value - lo;
    const x = slotX(lo, width.value) * (1 - t) + slotX(hi, width.value) * t;
    return {
      opacity: width.value > 0 ? 1 : 0,
      width: Math.max(0, width.value - PILL_INSET * 2),
      transform: [{ translateX: x + PILL_INSET }],
    };
  });

  // Android is edge-to-edge, so a 3-button system nav bar (~48dp, e.g. on
  // Samsung) overlaps a fixed bottom offset — float above the inset there.
  // iOS keeps the original fixed offset.
  const bottomOffset = Platform.OS === "android" ? Math.max(24, insets.bottom + 12) : 24;

  // Toasts float above the bar while the tabs are on screen (not while a
  // detail/settings page is pushed over them).
  const tabsFocused = useIsFocused();
  useEffect(() => {
    if (!tabsFocused) return;
    setToastBottomClearance(bottomOffset + BAR_HEIGHT);
    return () => setToastBottomClearance(0);
  }, [tabsFocused, bottomOffset]);

  const onTab = (key: TabKey) => {
    const route = state.routes.find((r) => r.name === key);
    if (!route) return;
    const focused = route.name === focusedName;
    const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) {
      haptic.selection();
      navigateToTab(route.key);
    }
  };

  const onLongTab = (key: TabKey) => {
    const route = state.routes.find((r) => r.name === key);
    if (route) emitter.emit({ type: "tabLongPress", target: route.key });
  };

  // The list tab is named for what the user tracks.
  const focus = useFocusPref();
  const tabLabel = (i: number) => (TABS[i].key === "medications" ? focusCopy(focus).tab : TABS[i].label);
  const tabIcon = (i: number): IconName =>
    TABS[i].key === "medications" && focus === "supplements" ? "Leaf" : TABS[i].icon;

  const tabItem = (i: number) => (
    <TabItem
      key={TABS[i].key}
      label={tabLabel(i)}
      icon={tabIcon(i)}
      slot={i}
      pos={pos}
      active={i === activeSlot && TABS[i].key === focusedName}
      onPress={() => onTab(TABS[i].key)}
      onLongPress={() => onLongTab(TABS[i].key)}
    />
  );

  return (
    <View
      pointerEvents="box-none"
      accessibilityRole="tablist"
      style={{
        position: "absolute",
        left: 16,
        right: 16,
        bottom: bottomOffset,
        height: BAR_HEIGHT,
      }}
    >
      <GlassCard
        variant="glassLight"
        borderRadius={999}
        intensity={55}
        style={{
          height: BAR_HEIGHT,
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: BAR_PAD,
        }}
      >
        <View
          pointerEvents="none"
          onLayout={(e: LayoutChangeEvent) => setBarW(e.nativeEvent.layout.width)}
          style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}
        >
          <Animated.View
            style={[
              {
                position: "absolute",
                top: (BAR_HEIGHT - PILL_H) / 2,
                height: PILL_H,
                borderRadius: PILL_H / 2,
                backgroundColor: "rgba(29,158,117,0.10)",
              },
              pillStyle,
            ]}
          />
        </View>
        {tabItem(0)}
        {tabItem(1)}
        <View style={{ width: FAB_GAP }} />
        {tabItem(2)}
        {tabItem(3)}
      </GlassCard>

      <Animated.View
        style={[
          {
            position: "absolute",
            top: "50%",
            left: "50%",
            marginTop: -FAB_SIZE / 2,
            marginLeft: -FAB_SIZE / 2,
          },
          fab.style,
        ]}
      >
        <Pressable
          onPress={() => {
            haptic.medium();
            router.push((addAction === "scan" ? "/(app)/scan" : "/quick-add") as never);
          }}
          onPressIn={fab.onPressIn}
          onPressOut={fab.onPressOut}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={addAction === "scan" ? "Scan a medication label" : "Add a medication"}
          style={[
            {
              width: FAB_SIZE,
              height: FAB_SIZE,
              borderRadius: FAB_SIZE / 2,
              backgroundColor: color.teal,
              borderWidth: 3,
              borderColor: color.whiteAlpha.a60,
              alignItems: "center",
              justifyContent: "center",
            },
            shadow.fab,
          ]}
        >
          <Icon name="Plus" size={30} color="#FFFFFF" strokeWidth={2.4} />
        </Pressable>
      </Animated.View>
    </View>
  );
}
