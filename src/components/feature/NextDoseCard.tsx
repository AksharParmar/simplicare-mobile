import { Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { usePressScale } from "../../hooks/usePressScale";
import { pressScale } from "../../theme/motion";
import { color, font } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { Check } from "../primitives/Check";
import { GlassCard } from "../primitives/GlassCard";
import { Icon } from "../primitives/Icon";
import { SectionLabel } from "../primitives/SectionLabel";

type Props = {
  name: string;
  dose: string;
  time: string;
  // The dose's time today has already passed — shown as a quiet "overdue" note.
  overdue?: boolean;
  // Supplements: a passed time reads as "earlier today" in grey, never red.
  gentle?: boolean;
  // Tapping the card body opens the medication.
  onOpen?: () => void;
  // Marks this dose taken straight from the hero card.
  onTake?: () => void;
};

export function NextDoseCard({ name, dose, time, overdue, gentle, onOpen, onTake }: Props) {
  const press = usePressScale(pressScale.card);
  // Softened danger tone: enough to notice, not an alarm.
  const lateColor = gentle ? color.gray : color.danger;
  const timeColor = overdue ? lateColor : gentle ? color.honey : color.teal;
  return (
    <Animated.View style={[{ marginTop: 20 }, press.style]}>
      {/* Open and Take are siblings, not nested: nested buttons are invalid on
          web and hide the inner one from screen readers. */}
      <GlassCard
        variant="glassLight"
        style={{
          padding: 18,
          paddingHorizontal: 20,
          flexDirection: "row",
          alignItems: "center",
          gap: 14,
        }}
      >
        <Pressable
          onPress={onOpen}
          onPressIn={press.onPressIn}
          onPressOut={press.onPressOut}
          disabled={!onOpen}
          accessibilityRole="button"
          accessibilityLabel={`${gentle ? "Up next" : "Next dose"}: ${name}${gentle ? ", supplement" : ""}${dose ? `, ${dose}` : ""}, at ${time}${overdue ? (gentle ? ", earlier today" : ", overdue") : ""}`}
          accessibilityHint={onOpen ? "Opens details" : undefined}
          style={{ flex: 1 }}
        >
          <SectionLabel style={{ paddingTop: 0, paddingBottom: 0 }}>
            {gentle ? "Up next" : "Next dose"}
          </SectionLabel>
          <Text
            style={{
              fontFamily: font.serif,
              fontSize: 22,
              color: color.forest,
              marginTop: 3,
            }}
            numberOfLines={2}
          >
            {name}
          </Text>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 6,
              marginTop: 2,
            }}
          >
            {dose ? (
              <>
                <Text
                  style={{
                    fontFamily: font.regular,
                    fontSize: 13,
                    color: color.gray,
                    flexShrink: 1,
                  }}
                >
                  {dose}
                </Text>
                <Text
                  style={{
                    fontFamily: font.regular,
                    fontSize: 13,
                    color: color.gray,
                  }}
                >
                  ·
                </Text>
              </>
            ) : null}
            <Icon name="Clock" size={13} color={timeColor} strokeWidth={1.8} />
            <Text
              style={{
                fontFamily: font.medium,
                fontSize: 13,
                color: timeColor,
                opacity: overdue ? 0.85 : 1,
              }}
            >
              {time}
            </Text>
            {overdue ? (
              <Text
                style={{
                  fontFamily: font.regular,
                  fontSize: 12,
                  color: lateColor,
                  opacity: 0.75,
                }}
              >
                {gentle ? "· earlier today" : "· overdue"}
              </Text>
            ) : null}
          </View>
        </Pressable>
        {onTake ? (
          // Own pressable (Check has no label prop) so screen readers hear
          // what this does rather than an unnamed checkbox.
          <Pressable
            onPress={() => {
              haptic.success();
              onTake();
            }}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={`Mark ${name} ${gentle ? "done" : "taken"}`}
            style={{ alignItems: "center", gap: 4 }}
          >
            <Check done={false} size={40} />
            <Text
              style={{
                fontFamily: font.medium,
                fontSize: 11,
                color: gentle ? color.honey : color.teal,
              }}
            >
              {gentle ? "Done" : "Take"}
            </Text>
          </Pressable>
        ) : null}
      </GlassCard>
    </Animated.View>
  );
}

// Shown in place of the next-dose card once every dose today is taken.
export function AllDoneCard({ count }: { count: number }) {
  return (
    <GlassCard
      variant="glassLight"
      style={{
        padding: 18,
        paddingHorizontal: 20,
        marginTop: 20,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: color.teal,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name="Check" size={22} color="#fff" strokeWidth={2.6} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: font.serif, fontSize: 22, color: color.forest }}>All done for today</Text>
        <Text
          style={{
            fontFamily: font.regular,
            fontSize: 13,
            color: color.gray,
            marginTop: 2,
          }}
        >
          {count === 1 ? "Your dose is" : `All ${count} doses are`} checked off. Nice work.
        </Text>
      </View>
    </GlassCard>
  );
}
