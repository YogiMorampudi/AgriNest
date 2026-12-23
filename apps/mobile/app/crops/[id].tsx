import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { deleteCrop, getCrop, updateCrop } from "../../src/api";
import { Badge, Button, Card, ChipRow, ErrorBanner, LoadingView, SuccessBanner } from "../../src/components/ui";
import { GROWTH_STAGES, formatDate, humanize, orderStatusTone } from "../../src/format";
import { colors, spacing } from "../../src/theme";

export default function CropDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const cropQuery = useQuery({
    queryKey: ["crop", id],
    queryFn: () => getCrop(id!),
    enabled: Boolean(id),
  });

  const stageMutation = useMutation({
    mutationFn: (growth_stage: string) => updateCrop(id!, { growth_stage }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["crop", id] });
      void qc.invalidateQueries({ queryKey: ["crops"] });
      setSuccess("Growth stage updated.");
      setError("");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not update crop."),
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteCrop(id!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["crops"] });
      void qc.invalidateQueries({ queryKey: ["farms"] });
      router.back();
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not delete crop."),
  });

  if (cropQuery.isLoading) return <LoadingView label="Loading crop..." />;
  if (cropQuery.isError || !cropQuery.data) {
    return (
      <View style={styles.container}>
        <ErrorBanner message={cropQuery.error instanceof Error ? cropQuery.error.message : "Crop not found."} />
      </View>
    );
  }

  const crop = cropQuery.data;
  const tone = orderStatusTone(crop.status);

  function confirmDelete() {
    Alert.alert("Delete crop?", `Remove ${crop.name} from ${crop.farm_name}?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => deleteMutation.mutate() },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <Card style={styles.card}>
        <Text style={styles.title}>{crop.name}</Text>
        <Text style={styles.meta}>
          {crop.farm_name} {crop.variety ? `• ${crop.variety}` : ""}
        </Text>
        <View style={styles.badges}>
          <Badge label={humanize(crop.status)} bg={tone.bg} fg={tone.fg} />
          <Badge label={crop.category_label || humanize(crop.category)} bg={colors.bgSubtle} fg={colors.textSecondary} />
          <Badge label={`${crop.area_acres} acres`} bg={colors.primarySoft} fg={colors.primary} />
        </View>

        <View style={styles.grid}>
          <Info label="Planted on" value={formatDate(crop.planted_on)} />
          <Info label="Expected harvest" value={formatDate(crop.expected_harvest_on)} />
          <Info label="Growth stage" value={crop.growth_stage_label || humanize(crop.growth_stage)} />
          <Info label="Stage logs" value={String(crop.stage_log_count)} />
        </View>

        {crop.notes ? (
          <View style={styles.notesBox}>
            <Text style={styles.infoLabel}>Notes</Text>
            <Text style={styles.notesText}>{crop.notes}</Text>
          </View>
        ) : null}
      </Card>

      {crop.can_manage ? (
        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>Update growth stage</Text>
          <ChipRow
            value={crop.growth_stage}
            onChange={(next) => stageMutation.mutate(next)}
            options={GROWTH_STAGES}
          />
        </Card>
      ) : null}

      {crop.can_manage ? (
        <Button
          label="Delete crop"
          variant="danger"
          loading={deleteMutation.isPending}
          onPress={confirmDelete}
        />
      ) : null}
    </ScrollView>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ width: "48%", marginBottom: spacing.md }}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, paddingBottom: 40 },
  card: { marginBottom: spacing.lg },
  title: { fontSize: 22, fontWeight: "800", color: colors.text },
  meta: { fontSize: 13, color: colors.textMuted, marginTop: 3 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: spacing.md },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  infoLabel: { fontSize: 11, fontWeight: "600", color: colors.textMuted, textTransform: "uppercase" },
  infoValue: { fontSize: 14, fontWeight: "700", color: colors.text, marginTop: 2 },
  notesBox: {
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  notesText: { fontSize: 13, color: colors.textSecondary, lineHeight: 19, marginTop: 4 },
  sectionTitle: { fontSize: 14, fontWeight: "700", color: colors.text, marginBottom: spacing.sm },
});
