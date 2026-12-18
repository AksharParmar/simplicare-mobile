import * as ImagePicker from "expo-image-picker";
import { ActivityIndicator, Alert, Image, Pressable, View } from "react-native";
import { color } from "../../theme/tokens";
import { Icon } from "../primitives/Icon";

type Props = {
  uri: string | null;
  onChange: (next: string | null) => void;
  size?: number;
  // Upload in progress: dims the photo, shows a spinner and ignores taps.
  saving?: boolean;
};

export function AvatarPicker({ uri, onChange, size = 96, saving = false }: Props) {
  const onPress = async () => {
    Alert.alert(
      "Profile photo",
      undefined,
      [
        {
          text: "Choose from library",
          onPress: async () => {
            // The system photo picker (iOS PHPicker / Android photo picker)
            // needs no library permission, so we don't ask for one.
            const res = await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ["images"],
              allowsEditing: true,
              aspect: [1, 1],
              quality: 0.85,
            });
            if (res.canceled || !res.assets?.[0]?.uri) return;
            // photo-service resizes and persists it (or uploads it).
            onChange(res.assets[0].uri);
          },
        },
        ...(uri
          ? [
              {
                text: "Remove",
                style: "destructive" as const,
                onPress: () => onChange(null),
              },
            ]
          : []),
        { text: "Cancel", style: "cancel" as const },
      ],
      { cancelable: true }
    );
  };

  const badgeSize = Math.max(28, size * 0.32);
  const badgeOffset = -Math.round(badgeSize * 0.08);

  return (
    <Pressable
      onPress={onPress}
      disabled={saving}
      accessibilityRole="button"
      accessibilityLabel="Change profile photo"
      accessibilityState={{ busy: saving }}
      style={({ pressed }) => ({
        width: size,
        height: size,
        position: "relative",
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {/* Circular avatar — clips photo to a circle */}
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color.pale,
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        {uri ? (
          <Image source={{ uri }} style={{ width: size, height: size }} />
        ) : (
          <Icon name="User" size={size * 0.45} color={color.forest} />
        )}
        {saving ? (
          <View
            style={{
              position: "absolute",
              inset: 0,
              backgroundColor: "rgba(255,255,255,0.55)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <ActivityIndicator color={color.forest} />
          </View>
        ) : null}
      </View>

      {/* Camera badge — sibling overlay, lives outside the clipped circle */}
      <View
        style={{
          position: "absolute",
          bottom: badgeOffset,
          right: badgeOffset,
          width: badgeSize,
          height: badgeSize,
          borderRadius: badgeSize / 2,
          backgroundColor: color.teal,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 2,
          borderColor: "#FFFFFF",
        }}
      >
        <Icon name="Camera" size={badgeSize * 0.5} color="#FFFFFF" strokeWidth={2.2} />
      </View>
    </Pressable>
  );
}
