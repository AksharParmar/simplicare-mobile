// Transparent confirmation modal for deleting a medication.
import { useLocalSearchParams, useNavigationContainerRef, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { rescheduleAllReminders } from "../lib/notifications";
import { useStore } from "../lib/store";
import { AnimatedModal, type CloseModal } from "../src/components/layout/AnimatedModal";
import { Button } from "../src/components/primitives/Button";
import { GlassCard } from "../src/components/primitives/GlassCard";
import { Icon } from "../src/components/primitives/Icon";
import { color, font } from "../src/theme/tokens";
import { haptic } from "../src/utils/haptics";

type NavState = { index?: number; routes: NavRoute[] };
type NavRoute = { name: string; params?: object; state?: NavState };

// How many screens of this med (its detail and edit) sit on top of a stack —
// i.e. it was deleted from Edit. Searches the whole tree rather than assuming
// where the app stack lives. 0 when none are open (deleted from the Meds
// list): just close the dialog.
function medScreensOnTop(state: NavState | undefined, medId: string): number {
  if (!state) return 0;
  const first = state.routes.findIndex(
    (r) => r.name.startsWith("medication/") && (r.params as { id?: string } | undefined)?.id === medId
  );
  if (first >= 0) return state.routes.length - first;
  for (const r of state.routes) {
    const n = medScreensOnTop(r.state, medId);
    if (n) return n;
  }
  return 0;
}

export default function DeleteMedication() {
  const params = useLocalSearchParams<{ id: string; name?: string }>();
  const router = useRouter();
  const navigation = useNavigationContainerRef();
  const store = useStore();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A destructive prompt should be felt as well as seen.
  useEffect(() => {
    haptic.warning();
  }, []);

  const onConfirm = async (close: CloseModal) => {
    if (!params.id) return;
    setDeleting(true);
    setError(null);
    try {
      await store.meds.remove(params.id);
      await rescheduleAllReminders(await store.meds.list());
      haptic.success();
      // From the list: close and stay there (it reloads on focus, dropping the
      // row). From Edit: close, then pop the deleted med's detail/edit screens
      // so you land wherever you opened it from (Meds, Home, Adherence…).
      const count = medScreensOnTop(navigation.getRootState() as NavState | undefined, params.id);
      if (count > 0) {
        close(() => {
          router.back();
          router.dismiss(count);
        });
      } else close();
    } catch (e) {
      const msg = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "Failed to delete.";
      haptic.error();
      setError(msg);
      setDeleting(false);
    }
  };

  return (
    <AnimatedModal variant="dialog" locked={deleting}>
      {({ close }) => (
        <View style={{ paddingHorizontal: 24 }}>
          <GlassCard
            variant="glassLight"
            style={{ padding: 26, alignItems: "center" }}
          >
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                backgroundColor: "rgba(192,73,47,0.1)",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 16,
              }}
            >
              <Icon name="Trash2" size={26} color={color.danger} />
            </View>
            <Text
              style={{ fontFamily: font.serif, fontSize: 23, color: color.ink, textAlign: "center" }}
            >
              Remove {params.name ?? "this medication"}?
            </Text>
            <Text
              style={{
                fontFamily: font.regular,
                fontSize: 15,
                color: color.gray,
                marginTop: 8,
                textAlign: "center",
                lineHeight: 22,
              }}
            >
              This deletes the medication and its reminder history. You can&apos;t undo this.
            </Text>
            {error ? (
              <Animated.Text
                entering={FadeIn.duration(180)}
                style={{
                  fontFamily: font.regular,
                  fontSize: 13,
                  color: color.danger,
                  marginTop: 12,
                }}
              >
                {error}
              </Animated.Text>
            ) : null}
            <View style={{ width: "100%", marginTop: 22, gap: 10 }}>
              <Button
                variant="dangerSolid"
                onPress={() => onConfirm(close)}
                loading={deleting}
                haptic="medium"
              >
                Remove medication
              </Button>
              <Button variant="ghost" onPress={() => close()}>
                Keep it
              </Button>
            </View>
          </GlassCard>
        </View>
      )}
    </AnimatedModal>
  );
}
