// 3-slide intro as one swipeable pager; the final slide requests notification
// permission. The `step` param (1-3) picks the starting slide so deep links to
// /onboarding/2 etc. still land on the right page.
import { useLocalSearchParams, useRouter } from "expo-router";
import { type ReactNode, useCallback, useRef, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  Extrapolation,
  FadeIn,
  FadeInDown,
  interpolate,
  interpolateColor,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { requestPermissions } from "../../../lib/notifications";
import { ForestBackground } from "../../../src/components/layout/ForestBackground";
import { Button } from "../../../src/components/primitives/Button";
import { GlassCard } from "../../../src/components/primitives/GlassCard";
import { Icon, type IconName } from "../../../src/components/primitives/Icon";
import { Pill } from "../../../src/components/primitives/Pill";
import { color, font } from "../../../src/theme/tokens";
import { haptic } from "../../../src/utils/haptics";

const TOTAL = 3;
const DOT = 7;
const DOT_ACTIVE = 22;

// Staggered first-show entrance for the pieces of a slide.
const rise = (i: number) => FadeInDown.duration(420).delay(120 + i * 90);

// One pagination dot. Width and colour follow the scroll position continuously,
// so the active pill stretches across as you drag rather than jumping on release.
function Dot({ index, progress }: { index: number; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const input = [index - 1, index, index + 1];
    return {
      width: interpolate(progress.value, input, [DOT, DOT_ACTIVE, DOT], Extrapolation.CLAMP),
      backgroundColor: interpolateColor(progress.value, input, [
        color.whiteAlpha.a30,
        color.sage,
        color.whiteAlpha.a30,
      ]),
    };
  });
  return <Animated.View style={[{ height: DOT, borderRadius: 999 }, style]} />;
}

function Dots({ progress }: { progress: SharedValue<number> }) {
  return (
    <View style={{ flexDirection: "row", gap: 7, justifyContent: "center" }}>
      {Array.from({ length: TOTAL }).map((_, i) => (
        <Dot key={i} index={i} progress={progress} />
      ))}
    </View>
  );
}

// A full-width page whose content drifts and fades slightly against the swipe,
// giving the pager a touch of depth.
function Page({
  index,
  progress,
  width,
  children,
}: {
  index: number;
  progress: SharedValue<number>;
  width: number;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const input = [index - 1, index, index + 1];
    return {
      opacity: interpolate(progress.value, input, [0.35, 1, 0.35], Extrapolation.CLAMP),
      transform: [
        {
          translateX: interpolate(
            progress.value,
            input,
            [width * 0.12, 0, -width * 0.12],
            Extrapolation.CLAMP
          ),
        },
      ],
    };
  });
  return (
    <View style={{ width, paddingHorizontal: 26 }}>
      <Animated.View style={[{ flex: 1, justifyContent: "center", gap: 26 }, style]}>
        {children}
      </Animated.View>
    </View>
  );
}

const STEPS: { icon: IconName; title: string; desc: string }[] = [
  { icon: "Plus", title: "Add your medications", desc: "Name, dose and time — once." },
  { icon: "Bell", title: "Get gentle reminders", desc: "We nudge you when it's time." },
  { icon: "Check", title: "Check them off", desc: "Tap to mark each dose taken." },
];

export default function OnboardingScreen() {
  const params = useLocalSearchParams<{ step: string }>();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const initialStep = Number(params.step ?? "1");
  // 0-based page index the pager opens on (route param is 1-based).
  const initialPage = Math.max(0, Math.min(TOTAL - 1, (Number.isFinite(initialStep) ? initialStep : 1) - 1));

  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  // Scroll position measured in pages (0 → 2), driving dots and parallax.
  const progress = useSharedValue(initialPage);
  const lastPage = useSharedValue(initialPage);
  const [page, setPage] = useState(initialPage);
  const positioned = useRef(false);
  const isLast = page === TOTAL - 1;

  const onPageChange = useCallback((next: number) => {
    setPage(next);
    haptic.selection();
  }, []);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      if (width <= 0) return;
      const p = e.contentOffset.x / width;
      progress.value = p;
      const idx = Math.max(0, Math.min(TOTAL - 1, Math.round(p)));
      if (idx !== lastPage.value) {
        lastPage.value = idx;
        scheduleOnRN(onPageChange, idx);
      }
    },
  });

  const scrollToPage = (i: number) => {
    scrollRef.current?.scrollTo({ x: i * width, animated: true });
  };

  const finish = () => router.replace("/(auth)/sign-up" as never);

  const goNext = () => {
    if (page < TOTAL - 1) scrollToPage(page + 1);
    else finish();
  };

  // Slide 3's primary button: actually fire the OS notification-permission
  // prompt (iOS + Android 13+) before continuing. "Not now" just skips it.
  const onAllowNotifications = async () => {
    try {
      await requestPermissions();
    } catch {
      /* denied or unavailable — continue regardless */
    }
    finish();
  };

  const goBack = () => {
    if (page > 0) scrollToPage(page - 1);
    else if (router.canGoBack()) router.back();
    else router.replace("/(auth)/splash" as never);
  };

  // "Not now" only belongs to the last slide. It stays mounted (so the footer
  // height — and with it the slide layout — never jumps) and fades in with
  // the swipe onto that slide.
  const notNowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [TOTAL - 2, TOTAL - 1], [0, 1], Extrapolation.CLAMP),
  }));

  return (
    <ForestBackground>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={{ flex: 1, paddingTop: 12, paddingBottom: 32 }}>
          <Animated.View
            entering={FadeIn.duration(300)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              minHeight: 32,
              paddingHorizontal: 26,
            }}
          >
            <Pressable
              onPress={goBack}
              hitSlop={8}
              style={{ marginLeft: -6 }}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <Icon name="ChevronLeft" size={26} color="#FFFFFF" />
            </Pressable>
            <Pressable onPress={finish} hitSlop={8} accessibilityRole="button">
              <Text style={{ fontFamily: font.regular, fontSize: 14, color: color.whiteAlpha.a60 }}>
                Skip
              </Text>
            </Pressable>
          </Animated.View>

          <Animated.ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            bounces={false}
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={onScroll}
            contentOffset={{ x: initialPage * width, y: 0 }}
            onLayout={() => {
              // contentOffset isn't honoured everywhere (Android) — position
              // once, without animation, on first layout.
              if (positioned.current || initialPage === 0) return;
              positioned.current = true;
              scrollRef.current?.scrollTo({ x: initialPage * width, animated: false });
            }}
            style={{ flex: 1 }}
          >
            <Page index={0} progress={progress} width={width}>
              <Animated.View entering={rise(0)}>
                <GlassCard
                  variant="glass"
                  style={{ padding: 30, alignItems: "center", gap: 18 }}
                >
                  <View
                    style={{
                      width: 96,
                      height: 96,
                      borderRadius: 26,
                      backgroundColor: color.whiteAlpha.a14,
                      borderWidth: 1,
                      borderColor: color.whiteAlpha.a25,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Icon name="Pill" size={48} color="#fff" strokeWidth={1.6} />
                  </View>
                  <Pill tone="glass">Today · 4 doses</Pill>
                </GlassCard>
              </Animated.View>
              <View>
                <Animated.Text
                  entering={rise(1)}
                  style={{ fontFamily: font.serif, fontSize: 34, color: "#fff", lineHeight: 38 }}
                >
                  Your medications,{"\n"}
                  <Text style={{ fontFamily: font.serifItalic, color: color.sage }}>organized</Text>.
                </Animated.Text>
                <Animated.Text
                  entering={rise(2)}
                  style={{
                    fontFamily: font.light,
                    fontSize: 16,
                    color: color.whiteAlpha.a72,
                    marginTop: 12,
                  }}
                >
                  Every dose, every day — in one calm place.
                </Animated.Text>
              </View>
            </Page>

            <Page index={1} progress={progress} width={width}>
              <Animated.Text
                entering={rise(0)}
                style={{ fontFamily: font.serif, fontSize: 34, color: "#fff" }}
              >
                How it works.
              </Animated.Text>
              <View style={{ gap: 14 }}>
                {STEPS.map((s, i) => (
                  <Animated.View key={s.title} entering={rise(i + 1)}>
                    <GlassCard
                      variant="glass"
                      style={{ padding: 18, flexDirection: "row", alignItems: "center", gap: 14 }}
                    >
                      <View
                        style={{
                          width: 46,
                          height: 46,
                          borderRadius: 13,
                          backgroundColor: color.teal,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Icon name={s.icon} size={22} color="#fff" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: font.medium, fontSize: 16, color: "#fff" }}>
                          {s.title}
                        </Text>
                        <Text
                          style={{
                            fontFamily: font.regular,
                            fontSize: 13,
                            color: color.whiteAlpha.a66,
                          }}
                        >
                          {s.desc}
                        </Text>
                      </View>
                    </GlassCard>
                  </Animated.View>
                ))}
              </View>
            </Page>

            <Page index={2} progress={progress} width={width}>
              <Animated.View entering={rise(0)}>
                <GlassCard
                  variant="glass"
                  style={{ padding: 30, alignItems: "center", gap: 16 }}
                >
                  <View
                    style={{
                      width: 84,
                      height: 84,
                      borderRadius: 42,
                      backgroundColor: color.whiteAlpha.a14,
                      borderWidth: 1,
                      borderColor: color.whiteAlpha.a25,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Icon name="Bell" size={40} color="#fff" strokeWidth={1.6} />
                  </View>
                  <Text style={{ fontFamily: font.serif, fontSize: 28, color: "#fff" }}>
                    Stay on schedule.
                  </Text>
                  <Text
                    style={{
                      fontFamily: font.light,
                      fontSize: 15,
                      color: color.whiteAlpha.a72,
                      textAlign: "center",
                    }}
                  >
                    Allow notifications so we can remind you the moment a dose is due.
                  </Text>
                </GlassCard>
              </Animated.View>
            </Page>
          </Animated.ScrollView>

          <Animated.View entering={rise(3)} style={{ gap: 18, paddingHorizontal: 26 }}>
            <Dots progress={progress} />
            <View style={{ gap: 12 }}>
              {/* Keyed so the label cross-fades when the last slide arrives. */}
              <Animated.View key={isLast ? "allow" : "continue"} entering={FadeIn.duration(220)}>
                {isLast ? (
                  <Button onPress={onAllowNotifications}>Allow notifications</Button>
                ) : (
                  // The page change fires its own selection haptic.
                  <Button onPress={goNext} haptic={null}>
                    Continue
                  </Button>
                )}
              </Animated.View>
              <Animated.View style={notNowStyle} pointerEvents={isLast ? "auto" : "none"}>
                <Pressable onPress={finish} hitSlop={8} disabled={!isLast} accessibilityRole="button">
                  <Text
                    style={{
                      fontFamily: font.regular,
                      fontSize: 14,
                      color: color.whiteAlpha.a60,
                      textAlign: "center",
                    }}
                  >
                    Not now
                  </Text>
                </Pressable>
              </Animated.View>
            </View>
          </Animated.View>
        </View>
      </SafeAreaView>
    </ForestBackground>
  );
}
