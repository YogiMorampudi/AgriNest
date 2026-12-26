import { Image, StyleSheet, View } from "react-native";
import { Sprout } from "lucide-react-native";
import { apiBase, getAccessToken } from "../auth";
import { useTheme } from "../theme-context";

export function PrivateApiImage({
  path,
  hasPhoto,
  height = 140,
  hidePlaceholder = false,
}: {
  path: string;
  hasPhoto: boolean;
  height?: number;
  hidePlaceholder?: boolean;
}) {
  const { colors } = useTheme();
  const token = getAccessToken();

  if (!hasPhoto || !token) {
    if (hidePlaceholder) return null;
    return (
      <View style={[styles.placeholder, { height, backgroundColor: colors.primarySoft }]}>
        <Sprout size={34} color={colors.primary} />
      </View>
    );
  }

  return (
    <Image
      source={{
        uri: `${apiBase}${path}`,
        headers: { Authorization: `Bearer ${token}` },
      }}
      style={[styles.img, { height, backgroundColor: colors.bgSubtle }]}
      resizeMode="cover"
    />
  );
}

export function PrivateListingImage({
  listingId,
  hasPhoto,
  height = 140,
}: {
  listingId: string;
  hasPhoto: boolean;
  height?: number;
}) {
  return (
    <PrivateApiImage
      path={`/api/v1/marketplace/listings/${listingId}/photo/`}
      hasPhoto={hasPhoto}
      height={height}
    />
  );
}

const styles = StyleSheet.create({
  img: {
    width: "100%",
    borderRadius: 12,
  },
  placeholder: {
    width: "100%",
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});
