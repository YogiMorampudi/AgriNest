import * as ImagePicker from "expo-image-picker";
import { Camera, Image as ImageIcon, Trash2 } from "lucide-react-native";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { radius, spacing } from "../theme";
import { useTheme } from "../theme-context";
import type { SelectedUploadFile } from "../types";

export function mapPickerAsset(asset: ImagePicker.ImagePickerAsset, idx = 0): SelectedUploadFile {
  const ext = asset.mimeType?.includes("png")
    ? "png"
    : asset.mimeType?.includes("webp")
      ? "webp"
      : "jpg";
  return {
    uri: asset.uri,
    name: asset.fileName || `agrinest-${Date.now()}-${idx}.${ext}`,
    type: asset.mimeType || (ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg"),
  };
}

export function SinglePhotoPicker({
  label = "Photo (optional)",
  file,
  onChange,
  onError,
  uploadProgress = null,
}: {
  label?: string;
  file: SelectedUploadFile | null;
  onChange: (next: SelectedUploadFile | null) => void;
  onError?: (message: string) => void;
  uploadProgress?: number | null;
}) {
  const { colors } = useTheme();

  async function takePhoto() {
    onError?.("");
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (perm.status !== "granted") {
        onError?.("Camera permission denied. Enable camera access in Android Settings.");
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        quality: 0.85,
        allowsEditing: true,
      });
      if (!res.canceled && res.assets[0]) {
        onChange(mapPickerAsset(res.assets[0]));
      }
    } catch {
      onError?.("Unable to open camera on this device.");
    }
  }

  async function chooseFromGallery() {
    onError?.("");
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== "granted") {
        onError?.("Gallery permission denied. Enable photo access in Android Settings.");
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.85,
        allowsEditing: true,
      });
      if (!res.canceled && res.assets[0]) {
        onChange(mapPickerAsset(res.assets[0]));
      }
    } catch {
      onError?.("Unable to open photo gallery.");
    }
  }

  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <View style={styles.btnRow}>
        <Pressable
          onPress={() => void takePhoto()}
          style={[styles.btn, { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder }]}
        >
          <Camera size={15} color={colors.primary} />
          <Text style={[styles.btnText, { color: colors.primary }]}>Camera</Text>
        </Pressable>
        <Pressable
          onPress={() => void chooseFromGallery()}
          style={[styles.btn, { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder }]}
        >
          <ImageIcon size={15} color={colors.primary} />
          <Text style={[styles.btnText, { color: colors.primary }]}>Gallery</Text>
        </Pressable>
      </View>

      {file ? (
        <View style={styles.previewWrap}>
          <Image
            source={{ uri: file.uri }}
            style={[styles.thumb, { borderColor: colors.primary }]}
          />
          <Pressable
            onPress={() => onChange(null)}
            style={[styles.removeBtn, { backgroundColor: colors.danger }]}
            accessibilityLabel="Remove selected photo"
          >
            <Trash2 size={12} color="#fff" />
          </Pressable>
        </View>
      ) : null}

      {uploadProgress !== null ? (
        <View style={{ marginTop: spacing.sm }}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary, marginBottom: 4 }}>
            Uploading... {uploadProgress}%
          </Text>
          <View style={[styles.track, { backgroundColor: colors.bgSubtle }]}>
            <View style={[styles.fill, { width: `${uploadProgress}%`, backgroundColor: colors.primary }]} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 12, fontWeight: "600", marginBottom: 6 },
  btnRow: { flexDirection: "row", gap: spacing.sm },
  btn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  btnText: { fontSize: 12, fontWeight: "700" },
  previewWrap: { position: "relative", alignSelf: "flex-start", marginTop: spacing.sm },
  thumb: { width: 88, height: 88, borderRadius: 10, borderWidth: 2 },
  removeBtn: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  track: { height: 7, borderRadius: 4, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4 },
});
