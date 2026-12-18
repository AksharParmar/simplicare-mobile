// Medication / Supplement switch at the top of the add and edit forms.
import { Text, View } from "react-native";
import { color, font } from "../../theme/tokens";
import type { ItemKind } from "../../utils/item-kind";
import { Segmented } from "../primitives/Segmented";

type Props = {
  value: ItemKind;
  onChange: (next: ItemKind) => void;
};

export function KindPicker({ value, onChange }: Props) {
  return (
    <View style={{ gap: 7 }}>
      <Segmented<ItemKind>
        options={[
          { value: "medication", label: "Medication", icon: "Pill" },
          { value: "supplement", label: "Supplement", icon: "Leaf" },
        ]}
        value={value}
        onChange={onChange}
        fontSize={14}
      />
      <Text style={{ fontFamily: font.regular, fontSize: 12, color: color.gray, paddingHorizontal: 2 }}>
        {value === "supplement"
          ? "Gentle reminders, no overdue alerts. Choose Medication for anything prescribed."
          : "Timed reminders with overdue alerts and adherence tracking."}
      </Text>
    </View>
  );
}
