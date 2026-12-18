// "Tailor it" block for the end of onboarding (guest setup and after sign-up):
// what you track, what the lock screen shows, and how firm reminders are.
// Three taps at most; every answer has a safe default and can change later.
import { Pressable, Text, View } from "react-native";
import { color, font } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import type { Focus } from "../../utils/profile-prefs";
import { FocusPicker } from "./FocusPicker";

export type TailorChoices = { focus: Focus; showNames: boolean; followUp: boolean };

export const DEFAULT_TAILOR: TailorChoices = { focus: "medications", showNames: false, followUp: true };

export function TailorSetup({ value, onChange }: { value: TailorChoices; onChange: (next: TailorChoices) => void }) {
  return (
    <View style={{ gap: 22 }}>
      <View style={{ gap: 10 }}>
        <Text style={labelStyle}>What will you track?</Text>
        <FocusPicker glass value={value.focus} onChange={(focus) => onChange({ ...value, focus })} />
      </View>
      <View style={{ gap: 10 }}>
        <Text style={labelStyle}>On the lock screen</Text>
        <Pair
          options={[
            { label: "Keep it private", hint: "“Time for your medication”", on: !value.showNames },
            { label: "Show names", hint: "“Metformin · 500 mg”", on: value.showNames },
          ]}
          onPick={(i) => onChange({ ...value, showNames: i === 1 })}
        />
      </View>
      {value.focus === "supplements" ? null : (
        <View style={{ gap: 10 }}>
          <Text style={labelStyle}>If a medication dose isn&apos;t checked off</Text>
          <Pair
            options={[
              { label: "Remind me again", hint: "One more nudge after 30 min", on: value.followUp },
              { label: "Just once", hint: "A single reminder", on: !value.followUp },
            ]}
            onPick={(i) => onChange({ ...value, followUp: i === 0 })}
          />
        </View>
      )}
    </View>
  );
}

function Pair({
  options,
  onPick,
}: {
  options: { label: string; hint: string; on: boolean }[];
  onPick: (i: number) => void;
}) {
  return (
    <View style={{ flexDirection: "row", gap: 10 }} accessibilityRole="radiogroup">
      {options.map((o, i) => (
        <Pressable
          key={o.label}
          onPress={() => {
            if (o.on) return;
            haptic.selection();
            onPick(i);
          }}
          accessibilityRole="radio"
          accessibilityState={{ checked: o.on }}
          style={{
            flex: 1,
            padding: 13,
            borderRadius: 16,
            borderWidth: o.on ? 2 : 1,
            borderColor: o.on ? color.sage : color.whiteAlpha.a16,
            backgroundColor: o.on ? color.whiteAlpha.a14 : color.whiteAlpha.a05,
            gap: 3,
          }}
        >
          <Text style={{ fontFamily: font.medium, fontSize: 15, color: "#fff" }}>{o.label}</Text>
          <Text style={{ fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: color.whiteAlpha.a60 }}>
            {o.hint}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const labelStyle = { fontFamily: font.regular, fontSize: 13, color: color.whiteAlpha.a60 } as const;
