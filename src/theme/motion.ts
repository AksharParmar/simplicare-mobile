// Shared motion presets so every surface moves with the same physics.
// Reanimated's springs/timings default to ReduceMotion.System, so these all
// collapse to instant changes when the OS "Reduce Motion" setting is on.
import { Easing, FadeInDown, type WithSpringConfig, type WithTimingConfig } from "react-native-reanimated";

export const spring = {
  // Critically damped, quick: presses, toggles, segment thumbs, tab indicator.
  snappy: { damping: 22, stiffness: 340, mass: 0.7 },
  // Release after a press. Settles fast with a barely-there overshoot.
  release: { damping: 16, stiffness: 260, mass: 0.7 },
  // Sheets and dialogs entering.
  sheet: { damping: 26, stiffness: 260, mass: 0.9 },
  // Small celebratory pop (dose checked).
  pop: { damping: 11, stiffness: 320, mass: 0.6 },
} satisfies Record<string, WithSpringConfig>;

export const timing = {
  fast: { duration: 160, easing: Easing.out(Easing.cubic) },
  base: { duration: 240, easing: Easing.out(Easing.cubic) },
  exit: { duration: 200, easing: Easing.in(Easing.cubic) },
} satisfies Record<string, WithTimingConfig>;

// How far a control shrinks while held.
export const pressScale = {
  button: 0.97,
  card: 0.985,
  icon: 0.86,
} as const;

// Staggered spring entrance for stacked content (auth screens): item `i`
// rises into place ~90ms after the one above it.
export const enterUp = (i: number, base = 80) =>
  FadeInDown.springify().damping(18).stiffness(160).mass(0.9).delay(base + i * 90);
