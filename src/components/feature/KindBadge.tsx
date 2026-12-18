// Small "Supplement" / "Medication" tag, shown when a list mixes both kinds.
import { Text, View } from "react-native";
import { font } from "../../theme/tokens";
import { KIND_ICON, KIND_LABEL, KIND_TINT, type ItemKind } from "../../utils/item-kind";
import { Icon } from "../primitives/Icon";

export function KindBadge({ kind }: { kind: ItemKind }) {
  const tint = KIND_TINT[kind];
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 999,
        backgroundColor: tint.bg,
      }}
    >
      <Icon name={KIND_ICON[kind]} size={11} color={tint.fg} strokeWidth={2} />
      {/* Small pill: grows with Dynamic Type, but capped so it can't crowd the row. */}
      <Text maxFontSizeMultiplier={1.5} style={{ fontFamily: font.medium, fontSize: 11, color: tint.fg }}>
        {KIND_LABEL[kind]}
      </Text>
    </View>
  );
}
