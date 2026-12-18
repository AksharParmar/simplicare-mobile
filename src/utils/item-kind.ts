// Wording and visuals for the two kinds of entry, plus the focus they default from.
import type { ItemKind } from "../../lib/store/types";
import type { IconName } from "../components/primitives/Icon";
import { color } from "../theme/tokens";
import type { Focus } from "./profile-prefs";

export type { ItemKind };

export const KIND_LABEL: Record<ItemKind, string> = {
  medication: "Medication",
  supplement: "Supplement",
};

export const KIND_ICON: Record<ItemKind, IconName> = {
  medication: "Pill",
  supplement: "Leaf",
};

export const KIND_TINT: Record<ItemKind, { fg: string; bg: string }> = {
  medication: { fg: color.teal, bg: color.pale },
  supplement: { fg: color.honey, bg: color.honeyPale },
};

// Which kind a new entry starts as. "Both" starts on medication, the safer pick.
export function defaultKindFor(focus: Focus): ItemKind {
  return focus === "supplements" ? "supplement" : "medication";
}

// Words that change with the user's focus.
export function focusCopy(focus: Focus) {
  switch (focus) {
    case "supplements":
      return {
        tab: "Routine",
        listTitle: "My routine",
        itemNoun: "supplement",
        emptyTitle: "No supplements\nyet.",
        emptyBody: "Add your vitamins and supplements and we'll give you a gentle nudge each day.",
        addCta: "Add supplement",
      };
    case "both":
      return {
        tab: "Meds",
        listTitle: "Meds & supplements",
        itemNoun: "item",
        emptyTitle: "Nothing scheduled\nyet.",
        emptyBody: "Add a medication or supplement and we'll remind you when it's time.",
        addCta: "Add an item",
      };
    default:
      return {
        tab: "Meds",
        listTitle: "My medications",
        itemNoun: "medication",
        emptyTitle: "Nothing scheduled\nyet.",
        emptyBody: "Add your first medication and we'll remind you when it's time.",
        addCta: "Add medication",
      };
  }
}

export const FOCUS_OPTIONS: { value: Focus; title: string; body: string; icon: IconName }[] = [
  {
    value: "supplements",
    title: "Daily supplements",
    body: "Vitamins, fish oil, creatine. Gentle daily nudges.",
    icon: "Leaf",
  },
  {
    value: "medications",
    title: "Prescription medications",
    body: "Timed doses, overdue alerts and adherence tracking.",
    icon: "Pill",
  },
  {
    value: "both",
    title: "Both",
    body: "Medications first, supplements alongside.",
    icon: "SlidersHorizontal",
  },
];
