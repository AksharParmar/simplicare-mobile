import { intervalDaysOf } from "../../utils/time";
import { Segmented } from "../primitives/Segmented";

export type Freq = "once" | "twice" | "thrice" | "custom" | "everyX";

export const FREQ_OPTIONS: { v: Freq; l: string }[] = [
  { v: "once", l: "Once" },
  { v: "twice", l: "Twice" },
  { v: "thrice", l: "3×" },
  { v: "custom", l: "Custom" },
  { v: "everyX", l: "Every N" },
];

export function freqValue(freq: string): Freq {
  if (freq === "once" || freq === "twice" || freq === "thrice") return freq;
  if (intervalDaysOf(freq) !== null) return "everyX";
  return "custom";
}

type Props = {
  value: Freq;
  onChange: (next: Freq) => void;
};

export function FrequencyPicker({ value, onChange }: Props) {
  return (
    <Segmented
      variant="chips"
      options={FREQ_OPTIONS.map((o) => ({ value: o.v, label: o.l }))}
      value={value}
      onChange={onChange}
    />
  );
}
