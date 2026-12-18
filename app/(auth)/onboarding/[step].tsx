// 3-slide intro as one swipeable pager. Each slide plays a short looping demo
// of the real thing (add, check off, get reminded) above a big headline; the
// final slide requests notification permission. The `step` param (1-3) picks the starting slide so deep links to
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
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { requestPermissions } from "../../../lib/notifications";
import { ForestBackground } from "../../../src/components/layout/ForestBackground";
import { Button } from "../../../src/components/primitives/Button";
import { AddDemo, CheckDemo, NudgeDemo } from "../../../src/components/feature/OnboardingDemos";
import { Icon } from "../../../src/components/primitives/Icon";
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

// A full-width page in two layers: the demo drifts further than the copy
// against the swipe, which gives the pager depth without any chrome. With
// Reduce Motion on, pages only cross-fade (no drift or scale).
function Page({
  index,
  current,
  progress,
  width,
  height,
  demo,
  step,
  title,
  body,
}: {
  index: number;
  // Off-screen pages are hidden from screen readers (they're faded out).
  current: boolean;
  progress: SharedValue<number>;
  width: number;
  height: number;
  demo: ReactNode;
  step: string;
  title: ReactNode;
  body: string;
}) {
  const reduceMotion = useReducedMotion();
  const demoStyle = useAnimatedStyle(() => {
    const input = [index - 1, index, index + 1];
    const opacity = interpolate(progress.value, input, [0, 1, 0], Extrapolation.CLAMP);
    if (reduceMotion) return { opacity };
    return {
      opacity,
      transform: [
        { translateX: interpolate(progress.value, input, [width * 0.35, 0, -width * 0.35], Extrapolation.CLAMP) },
        { scale: interpolate(progress.value, input, [0.94, 1, 0.94], Extrapolation.CLAMP) },
      ],
    };
  });
  const copyStyle = useAnimatedStyle(() => {
    const input = [index - 1, index, index + 1];
    const opacity = interpolate(progress.value, input, [0, 1, 0], Extrapolation.CLAMP);
    if (reduceMotion) return { opacity };
    return {
      opacity,
      transform: [
        { translateX: interpolate(progress.value, input, [width * 0.12, 0, -width * 0.12], Extrapolation.CLAMP) },
      ],
    };
  });
  return (
    <View
      style={{ width, height, paddingHorizontal: 28 }}
      accessibilityElementsHidden={!current}
      importantForAccessibility={current ? "auto" : "no-hide-descendants"}
    >
      {/* The looping demo is illustration (sample names and times), so screen
          readers get the headline and body below instead. */}
      <Animated.View
        style={[{ flex: 1, justifyContent: "center" }, demoStyle]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {demo}
      </Animated.View>
      {/* Display sizes are capped so the copy can't push the demo off the page. */}
      <Animated.View style={[{ paddingBottom: 28 }, copyStyle]}>
        <Text
          maxFontSizeMultiplier={1.5}
          style={{
            fontFamily: font.medium,
            fontSize: 12,
            letterSpacing: 1.2,
            textTransform: "uppercase",
            color: color.sage,
            marginBottom: 10,
          }}
        >
          {step}
        </Text>
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.2}
          style={{ fontFamily: font.serif, fontSize: 44, lineHeight: 46, color: "#fff", letterSpacing: -0.5 }}
        >
          {title}
        </Text>
        <Text
          maxFontSizeMultiplier={1.6}
          style={{
            fontFamily: font.light,
            fontSize: 16,
            lineHeight: 23,
            color: color.whiteAlpha.a72,
            marginTop: 12,
            maxWidth: 330,
          }}
        >
          {body}
        </Text>
      </Animated.View>
    </View>
  );
}

const accent = (t: string) => <Text style={{ fontFamily: font.serifItalic, color: color.sage }}>{t}</Text>;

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
  // Pages fill the pager's height (a horizontal ScrollView won't stretch them).
  const [pagerH, setPagerH] = useState(0);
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
              hitSlop={10}
              style={{ marginLeft: -6 }}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <Icon name="ChevronLeft" size={26} color="#FFFFFF" />
            </Pressable>
            <Pressable
              onPress={finish}
              hitSlop={{ top: 13, bottom: 13, left: 12, right: 12 }}
              accessibilityRole="button"
            >
              <Text maxFontSizeMultiplier={1.6} style={{ fontFamily: font.regular, fontSize: 14, color: color.whiteAlpha.a60 }}>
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
            onLayout={(e) => {
              setPagerH(e.nativeEvent.layout.height);
              // contentOffset isn't honoured everywhere (Android) — position
              // once, without animation, on first layout.
              if (positioned.current || initialPage === 0) return;
              positioned.current = true;
              scrollRef.current?.scrollTo({ x: initialPage * width, animated: false });
            }}
            style={{ flex: 1 }}
          >
            <Page
              index={0}
              current={page === 0}
              progress={progress}
              width={width}
              height={pagerH}
              step="1 of 3 · Add"
              demo={<AddDemo active={page === 0} />}
              title={<>Add it once,{"\n"}{accent("that's it")}.</>}
              body="Type the name, dose and time, or scan the label. Medications and supplements both work."
            />
            <Page
              index={1}
              current={page === 1}
              progress={progress}
              width={width}
              height={pagerH}
              step="2 of 3 · Check off"
              demo={<CheckDemo active={page === 1} />}
              title={<>Tap when{"\n"}it&apos;s {accent("taken")}.</>}
              body="Check off each dose and watch your week fill in. That's all there is to remember."
            />
            <Page
              index={2}
              current={page === 2}
              progress={progress}
              width={width}
              height={pagerH}
              step="3 of 3 · Reminders"
              demo={<NudgeDemo active={page === 2} />}
              title={<>We&apos;ll nudge{"\n"}you on {accent("time")}.</>}
              body="A quiet reminder at each dose time. Lock-screen text stays private unless you choose to show names."
            />
          </Animated.ScrollView>

          <Animated.View entering={rise(3)} style={{ gap: 18, paddingHorizontal: 26 }}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Dots progress={progress} />
            </View>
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
              <Animated.View
                style={notNowStyle}
                pointerEvents={isLast ? "auto" : "none"}
                // Invisible until the last slide, so keep it from screen readers too.
                accessibilityElementsHidden={!isLast}
                importantForAccessibility={isLast ? "auto" : "no-hide-descendants"}
              >
                <Pressable
                  onPress={finish}
                  hitSlop={{ top: 10, bottom: 13, left: 16, right: 16 }}
                  disabled={!isLast}
                  accessibilityRole="button"
                >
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
