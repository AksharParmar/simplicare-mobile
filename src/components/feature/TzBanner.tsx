// Shown on Home after the phone changes time zone: reminders can follow local
// time (the default) or stay on home time for the trip. Asked once per zone.
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import {
  currentZone,
  getHomeZone,
  getTzMode,
  type HomeZone,
  rescheduleAllReminders,
  setHomeZone,
  setTzMode,
} from "../../../lib/notifications";
import { useStore } from "../../../lib/store";
import { color, font } from "../../theme/tokens";
import { haptic } from "../../utils/haptics";
import { Icon } from "../primitives/Icon";

const city = (tz: string) => tz.split("/").pop()?.replace(/_/g, " ") ?? tz;

type State = { kind: "hidden" } | { kind: "ask"; home: HomeZone; here: HomeZone } | { kind: "home"; home: HomeZone };

export function TzBanner() {
  const store = useStore();
  const [state, setState] = useState<State>({ kind: "hidden" });

  const check = useCallback(async () => {
    const here = currentZone();
    const home = await getHomeZone();
    if (!home) {
      await setHomeZone(here);
      return setState({ kind: "hidden" });
    }
    const mode = await getTzMode();
    if (home.offsetMin === here.offsetMin) {
      // Back home (or a zone with the same offset): nothing to shift.
      if (mode.mode === "home") {
        await setTzMode({ mode: "local" });
        await rescheduleAllReminders(await store.meds.list());
      }
      return setState({ kind: "hidden" });
    }
    if (mode.mode === "home") return setState({ kind: "home", home });
    if (mode.decidedFor === here.tz) return setState({ kind: "hidden" });
    setState({ kind: "ask", home, here });
  }, [store]);

  useFocusEffect(
    useCallback(() => {
      check().catch(() => {});
    }, [check])
  );

  const choose = async (mode: "local" | "home") => {
    haptic.selection();
    await setTzMode({ mode, decidedFor: currentZone().tz });
    await rescheduleAllReminders(await store.meds.list());
    check().catch(() => {});
  };

  if (state.kind === "hidden") return null;

  const text =
    state.kind === "ask"
      ? `You're in a new time zone (${city(state.here.tz)}). Reminders follow local time, so an 8:00 AM dose reminds you at 8:00 AM here.`
      : `Reminders are on home time (${city(state.home.tz)}) for this trip.`;

  return (
    <Animated.View
      entering={FadeIn.duration(220)}
      exiting={FadeOut.duration(150)}
      accessibilityLiveRegion="polite"
      style={{
        marginTop: 18,
        padding: 14,
        borderRadius: 18,
        backgroundColor: color.pale,
        flexDirection: "row",
        gap: 10,
        alignItems: "flex-start",
      }}
    >
      <Icon name="Clock" size={17} color={color.teal2} strokeWidth={1.9} />
      <View style={{ flex: 1, gap: 10 }}>
        <Text style={{ fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: color.forest }}>{text}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 18 }}>
          {state.kind === "ask" ? (
            <>
              <Link label="Use local time" onPress={() => choose("local")} />
              <Link label="Keep home time" onPress={() => choose("home")} muted />
            </>
          ) : (
            <Link label="Switch to local time" onPress={() => choose("local")} />
          )}
        </View>
      </View>
    </Animated.View>
  );
}

function Link({ label, onPress, muted }: { label: string; onPress: () => void; muted?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      // 24pt row plus slop: a 44pt target without spacing the links apart.
      hitSlop={{ top: 10, bottom: 10, left: 9, right: 9 }}
      accessibilityRole="button"
      style={{ minHeight: 24, justifyContent: "center" }}
    >
      <Text style={{ fontFamily: font.medium, fontSize: 14, color: muted ? color.gray : color.teal2 }}>{label}</Text>
    </Pressable>
  );
}
