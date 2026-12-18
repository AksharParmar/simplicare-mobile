// Looping mini-demos for the onboarding slides. Each one replays a real
// moment from the app (adding an item, checking doses off, a reminder
// arriving) on a single timeline `t` (0 → 1) that repeats while its slide is
// on screen. With Reduce Motion on, they hold on their finished frame.
import { useEffect } from "react";
import { PixelRatio, Text, View, type TextStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { color, font } from "../../theme/tokens";
import { Icon } from "../primitives/Icon";

// The demos are fixed-size mockups (typed lines, notification banners), so
// their text only scales a little with Dynamic Type. They're decorative: the
// onboarding pager hides them from screen readers.
const TEXT_CAP = 1.3;

// Progress through [a, b] of the timeline, eased. 0 before, 1 after.
function seg(t: number, a: number, b: number) {
  "worklet";
  const p = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return 1 - Math.pow(1 - p, 3);
}

// Whole demo fades in at the start of each loop and out at the end, so the
// restart never pops.
function useLoopFade(t: SharedValue<number>) {
  return useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.04, 0.92, 1], [0, 1, 1, 0]),
  }));
}

export function useDemoTimeline(active: boolean, duration: number, restFrame = 0.88) {
  const reduced = useReducedMotion();
  const t = useSharedValue(reduced ? restFrame : 0);
  useEffect(() => {
    cancelAnimation(t);
    if (reduced) {
      t.value = restFrame;
      return;
    }
    if (!active) {
      t.value = 0;
      return;
    }
    t.value = 0;
    t.value = withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [active, duration, reduced, restFrame, t]);
  return t;
}

// ── 1. Adding an item ───────────────────────────────────────────

// Text that types itself in over [from, to], with a caret while typing.
function TypedLine({
  t,
  from,
  to,
  text,
  style,
}: {
  t: SharedValue<number>;
  from: number;
  to: number;
  text: string;
  style: TextStyle;
}) {
  const width = useSharedValue(0);
  const steps = text.length;
  const clip = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, (t.value - from) / (to - from)));
    return { width: width.value * (Math.ceil(p * steps) / steps) };
  });
  const caret = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, (t.value - from) / (to - from)));
    const visible = t.value >= from - 0.04 && t.value <= to + 0.06;
    return {
      opacity: visible ? 1 : 0,
      transform: [{ translateX: width.value * (Math.ceil(p * steps) / steps) + 2 }],
    };
  });
  // Row height follows the (capped) text scale so larger text isn't clipped.
  const h = (style.fontSize ?? 16) * 1.3 * Math.min(PixelRatio.getFontScale(), TEXT_CAP);
  return (
    <View style={{ height: h, justifyContent: "center" }}>
      <Text
        maxFontSizeMultiplier={TEXT_CAP}
        style={[style, { position: "absolute", opacity: 0 }]}
        numberOfLines={1}
        onLayout={(e) => {
          width.value = e.nativeEvent.layout.width;
        }}
      >
        {text}
      </Text>
      <Animated.View style={[{ overflow: "hidden", height: h, justifyContent: "center" }, clip]}>
        {/* Absolutely placed so the clip never squeezes (and ellipsizes) it. */}
        <Text maxFontSizeMultiplier={TEXT_CAP} style={[style, { position: "absolute", left: 0, width: 600 }]}>{text}</Text>
      </Animated.View>
      <Animated.View
        style={[
          { position: "absolute", left: 0, width: 2, height: h * 0.8, borderRadius: 1, backgroundColor: color.sage },
          caret,
        ]}
      />
    </View>
  );
}

function FieldUnderline({ t, from, to }: { t: SharedValue<number>; from: number; to: number }) {
  const focus = useAnimatedStyle(() => ({
    transform: [{ scaleX: seg(t.value, from - 0.04, from + 0.04) }],
    opacity: 1 - seg(t.value, to + 0.04, to + 0.1),
  }));
  return (
    <View style={{ height: 1, backgroundColor: color.whiteAlpha.a25, marginTop: 6 }}>
      <Animated.View
        style={[{ position: "absolute", left: 0, right: 0, top: -0.5, height: 2, backgroundColor: color.sage }, focus]}
      />
    </View>
  );
}

function Chip({ t, at, label }: { t: SharedValue<number>; at: number; label: string }) {
  const style = useAnimatedStyle(() => {
    const p = seg(t.value, at, at + 0.06);
    return { opacity: p, transform: [{ scale: 0.85 + 0.15 * p }] };
  });
  return (
    <Animated.View
      style={[
        {
          paddingHorizontal: 12,
          paddingVertical: 6,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: color.whiteAlpha.a30,
        },
        style,
      ]}
    >
      <Text maxFontSizeMultiplier={TEXT_CAP} style={{ fontFamily: font.medium, fontSize: 13, color: "#fff" }}>{label}</Text>
    </Animated.View>
  );
}

export function AddDemo({ active }: { active: boolean }) {
  const t = useDemoTimeline(active, 5200);
  const fade = useLoopFade(t);
  // The form lifts away as the finished row lands in today's list.
  const form = useAnimatedStyle(() => {
    const p = seg(t.value, 0.6, 0.72);
    return { opacity: 1 - p * 0.75, transform: [{ translateY: -14 * p }] };
  });
  const row = useAnimatedStyle(() => {
    const p = seg(t.value, 0.64, 0.78);
    return { opacity: p, transform: [{ translateY: 26 * (1 - p) }] };
  });
  const check = useAnimatedStyle(() => ({ transform: [{ scale: seg(t.value, 0.76, 0.82) }] }));
  const label = { fontFamily: font.regular, fontSize: 12, color: color.whiteAlpha.a60, letterSpacing: 0.3 } as const;
  return (
    <Animated.View style={[{ gap: 26 }, fade]}>
      <Animated.View style={[{ gap: 18 }, form]}>
        <View>
          <Text maxFontSizeMultiplier={TEXT_CAP} style={label}>Medication name</Text>
          <TypedLine t={t} from={0.06} to={0.28} text="Metformin" style={{ fontFamily: font.serif, fontSize: 30, color: "#fff" }} />
          <FieldUnderline t={t} from={0.06} to={0.28} />
        </View>
        <View>
          <Text maxFontSizeMultiplier={TEXT_CAP} style={label}>Dosage</Text>
          <TypedLine t={t} from={0.32} to={0.44} text="500 mg" style={{ fontFamily: font.serif, fontSize: 30, color: "#fff" }} />
          <FieldUnderline t={t} from={0.32} to={0.44} />
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Chip t={t} at={0.48} label="Twice daily" />
          <Chip t={t} at={0.53} label="8:00 AM" />
          <Chip t={t} at={0.56} label="8:00 PM" />
        </View>
      </Animated.View>

      <Animated.View style={[{ flexDirection: "row", alignItems: "center", gap: 14 }, row]}>
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: 14,
            borderWidth: 1.5,
            borderColor: color.sage,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Animated.View style={check}>
            <Icon name="Check" size={15} color={color.sage} strokeWidth={2.6} />
          </Animated.View>
        </View>
        <View style={{ flex: 1 }}>
          <Text maxFontSizeMultiplier={TEXT_CAP} style={{ fontFamily: font.medium, fontSize: 16, color: "#fff" }}>Metformin</Text>
          <Text maxFontSizeMultiplier={TEXT_CAP} style={{ fontFamily: font.regular, fontSize: 13, color: color.whiteAlpha.a60 }}>
            8:00 AM · 500 mg · added to today
          </Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

// ── 2. Checking doses off ───────────────────────────────────────

const CHECK_ROWS = [
  { name: "Metformin", sub: "8:00 AM · 500 mg", supp: false },
  { name: "Lisinopril", sub: "8:30 AM · 10 mg", supp: false },
  { name: "Vitamin D3", sub: "8:00 AM · 2000 IU", supp: true },
  { name: "Fish oil", sub: "8:00 AM · 2 softgels", supp: true },
];
const CHECK_AT = [0.12, 0.26, 0.4, 0.52];

function CheckRow({ t, at, row, first }: { t: SharedValue<number>; at: number; row: (typeof CHECK_ROWS)[number]; first: boolean }) {
  const fill = useAnimatedStyle(() => {
    const p = seg(t.value, at, at + 0.05);
    return { opacity: p, transform: [{ scale: 0.6 + 0.4 * p }] };
  });
  const text = useAnimatedStyle(() => ({ opacity: 1 - 0.45 * seg(t.value, at, at + 0.06) }));
  const tint = row.supp ? color.honeyPale : color.sage;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        paddingVertical: 11,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: color.whiteAlpha.a10,
      }}
    >
      <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: color.whiteAlpha.a30 }}>
        <Animated.View
          style={[
            {
              position: "absolute",
              inset: -1.5,
              borderRadius: 13,
              backgroundColor: tint,
              alignItems: "center",
              justifyContent: "center",
            },
            fill,
          ]}
        >
          <Icon name="Check" size={14} color={color.forest} strokeWidth={2.8} />
        </Animated.View>
      </View>
      <Animated.View style={[{ flex: 1 }, text]}>
        <Text maxFontSizeMultiplier={TEXT_CAP} style={{ fontFamily: font.medium, fontSize: 16, color: "#fff" }}>{row.name}</Text>
        <Text maxFontSizeMultiplier={TEXT_CAP} style={{ fontFamily: font.regular, fontSize: 13, color: color.whiteAlpha.a60 }}>{row.sub}</Text>
      </Animated.View>
      {row.supp ? <Icon name="Leaf" size={15} color={color.honeyPale} strokeWidth={1.8} /> : null}
    </View>
  );
}

const WEEK = ["S", "M", "T", "W", "T", "F", "S"];
const TODAY = 5;

function WeekDot({ t, i }: { t: SharedValue<number>; i: number }) {
  const style = useAnimatedStyle(() => {
    if (i !== TODAY) return {};
    const p = seg(t.value, 0.6, 0.68);
    const pop = interpolate(t.value, [0.6, 0.65, 0.7], [1, 1.35, 1], "clamp");
    return { backgroundColor: p > 0.5 ? color.sage : "transparent", borderColor: p > 0.5 ? color.sage : color.whiteAlpha.a60, transform: [{ scale: pop }] };
  });
  const past = i < TODAY;
  return (
    <View style={{ alignItems: "center", gap: 6 }}>
      <Animated.View
        style={[
          {
            width: 12,
            height: 12,
            borderRadius: 6,
            borderWidth: 1.5,
            borderColor: past ? color.sage : color.whiteAlpha.a30,
            backgroundColor: past ? color.sage : "transparent",
          },
          style,
        ]}
      />
      <Text maxFontSizeMultiplier={TEXT_CAP} style={{ fontFamily: font.medium, fontSize: 11, color: i === TODAY ? "#fff" : color.whiteAlpha.a60 }}>
        {WEEK[i]}
      </Text>
    </View>
  );
}

export function CheckDemo({ active }: { active: boolean }) {
  const t = useDemoTimeline(active, 4800);
  const fade = useLoopFade(t);
  const bar = useAnimatedStyle(() => {
    let n = 0;
    for (const at of CHECK_AT) n += seg(t.value, at, at + 0.06);
    return { width: `${(n / CHECK_AT.length) * 100}%` };
  });
  const streak = useAnimatedStyle(() => {
    const p = seg(t.value, 0.66, 0.74);
    return { opacity: p, transform: [{ translateY: 6 * (1 - p) }] };
  });
  return (
    <Animated.View style={[{ gap: 22 }, fade]}>
      <View>
        {CHECK_ROWS.map((r, i) => (
          <CheckRow key={r.name} t={t} at={CHECK_AT[i]} row={r} first={i === 0} />
        ))}
      </View>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: color.whiteAlpha.a14, overflow: "hidden" }}>
        <Animated.View style={[{ height: 4, borderRadius: 2, backgroundColor: color.sage }, bar]} />
      </View>
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
        <View style={{ flexDirection: "row", gap: 14 }}>
          {WEEK.map((_, i) => (
            <WeekDot key={i} t={t} i={i} />
          ))}
        </View>
        <Animated.View style={[{ flexDirection: "row", alignItems: "center", gap: 5 }, streak]}>
          <Icon name="Flame" size={14} color={color.sage} strokeWidth={1.8} />
          <Text maxFontSizeMultiplier={TEXT_CAP} style={{ fontFamily: font.medium, fontSize: 13, color: "#fff" }}>6-day streak</Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

// ── 3. A reminder arriving ──────────────────────────────────────

const BANNER_H = 74;

function Banner({ supp, title, body }: { supp: boolean; title: string; body: string }) {
  return (
    <View
      style={{
        height: BANNER_H,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 14,
        borderRadius: 22,
        backgroundColor: "rgba(255,255,255,0.9)",
      }}
    >
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: 10,
          backgroundColor: supp ? color.honey : color.forest,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name={supp ? "Leaf" : "Pill"} size={19} color="#fff" strokeWidth={1.9} />
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text maxFontSizeMultiplier={TEXT_CAP} style={{ fontFamily: font.medium, fontSize: 14, color: color.ink }} numberOfLines={1}>
            {title}
          </Text>
          <Text maxFontSizeMultiplier={TEXT_CAP} style={{ fontFamily: font.regular, fontSize: 12, color: color.gray }}>now</Text>
        </View>
        <Text maxFontSizeMultiplier={TEXT_CAP} style={{ fontFamily: font.regular, fontSize: 13, color: color.gray, marginTop: 1 }} numberOfLines={1}>
          {body}
        </Text>
      </View>
    </View>
  );
}

export function NudgeDemo({ active }: { active: boolean }) {
  const t = useDemoTimeline(active, 5000, 0.8);
  const fade = useLoopFade(t);
  const clock = useAnimatedStyle(() => ({ opacity: 0.35 + 0.65 * seg(t.value, 0.02, 0.1) }));
  // Newest notification lands on top and pushes the older one down, like iOS.
  const second = useAnimatedStyle(() => {
    const p = seg(t.value, 0.46, 0.58);
    return { opacity: p, transform: [{ translateY: -24 * (1 - p) }, { scale: 0.96 + 0.04 * p }] };
  });
  const first = useAnimatedStyle(() => {
    const enter = seg(t.value, 0.1, 0.22);
    const push = seg(t.value, 0.46, 0.58);
    return {
      opacity: enter * (1 - 0.25 * push),
      transform: [{ translateY: -24 * (1 - enter) + (BANNER_H + 10) * push }, { scale: (0.96 + 0.04 * enter) * (1 - 0.04 * push) }],
    };
  });
  return (
    <Animated.View style={[{ gap: 26 }, fade]}>
      <Animated.View style={[{ alignItems: "center" }, clock]}>
        <Text maxFontSizeMultiplier={TEXT_CAP} style={{ fontFamily: font.light, fontSize: 64, color: "#fff", letterSpacing: -1, lineHeight: 70 }}>8:00</Text>
        <Text maxFontSizeMultiplier={TEXT_CAP} style={{ fontFamily: font.regular, fontSize: 14, color: color.whiteAlpha.a70 }}>Friday, December 18</Text>
      </Animated.View>
      <View style={{ height: BANNER_H * 2 + 10 }}>
        <Animated.View style={[{ position: "absolute", left: 0, right: 0 }, first]}>
          <Banner supp={false} title="Time for your medication" body="Open SimpliCare to see which dose is due." />
        </Animated.View>
        <Animated.View style={[{ position: "absolute", left: 0, right: 0 }, second]}>
          <Banner supp title="Time for your supplements" body="A quick check-in for today's routine." />
        </Animated.View>
      </View>
    </Animated.View>
  );
}
