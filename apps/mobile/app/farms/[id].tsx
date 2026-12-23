import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ChevronRight, MapPin } from "lucide-react-native";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { deleteFarm, getFarm, listCrops } from "../../src/api";
import { Badge, Button, Card, ErrorBanner, LoadingView } from "../../src/components/ui";
import { formatDate, humanize, orderStatusTone } from "../../src/format";
import { colors, spacing } from "../../src/theme";

export default function FarmDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const [error, setError] = useState("");

  const farmQuery = useQuery({
    queryKey: ["farm", id],
    queryFn: () => getFarm(id!),
    enabled: Boolean(id),
  });
  const cropsQuery = useQuery({
    queryKey: ["crops", "farm", id],
    queryFn: () => listCrops(id!),
    enabled: Boolean(id),
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteFarm(id!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["farms"] });
      void qc.invalidateQueries({ queryKey: ["crops"] });
      router.back();
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not delete farm."),
  });

  if (farmQuery.isLoading) return <LoadingView label="Loading farm..." />;
  if (farmQuery.isError || !farmQuery.data) {
    return (
      <View style={styles.container}>
        <ErrorBanner message={farmQuery.error instanceof Error ? farmQuery.error.message : "Farm not found."} />
      </View>
    );
  }

  const farm = farmQuery.data;
  const crops = cropsQuery.data ?? [];

  function confirmDelete() {
    Alert.alert("Delete farm?", `This will permanently remove ${farm.name} and its crops.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => deleteMutation.mutate() },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ErrorBanner message={error} />
      <Card style={styles.card}>
        <Text style={styles.title}>{farm.name}</Text>
        <View style={styles.metaRow}>
          <MapPin size={14} color={colors.textMuted} />
          <Text style={styles.meta}>{farm.location || "Location not set"}</Text>
        </View>
        <View style={styles.badges}>
          <Badge label={`${farm.land_area_acres} acres`} bg={colors.primarySoft} fg={colors.primary} />
          <Badge label={`${farm.crop_count} crops`} bg={colors.infoSoft} fg={colors.info} />
          <Badge label={`${farm.member_count} members`} bg={colors.bgSubtle} fg={colors.textSecondary} />
        </View>
        <View style={styles.grid}>
          <InfoItem label="Soil type" value={farm.soil_type || "—"} />
          <InfoItem label="Water source" value={farm.water_source || "—"} />
          <InfoItem label="Irrigation" value={farm.irrigation_type || "—"} />
          <InfoItem label="Added" value={formatDate(farm.created_at)} />
        </View>
      </Card>

      <Text style={styles.sectionTitle}>Crops on this farm ({crops.length})</Text>
      {crops.length === 0 ? (
        <Card>
          <Text style={styles.meta}>No crops recorded on this farm yet.</Text>
        </Card>
      ) : (
        crops.map((crop) => {
          const tone = orderStatusTone(crop.status);
          return (
            <Pressable
              key={crop.id}
              onPress={() => router.push(`/crops/${crop.id}`)}
              style={{ marginBottom: spacing.sm }}
            >
              <Card style={styles.cropCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cropName}>{crop.name}</Text>
                  <Text style={styles.meta}>{crop.area_acres} acres • {crop.growth_stage_label || humanize(crop.growth_stage)}</Text>
                </View>
                <Badge label={humanize(crop.status)} bg={tone.bg} fg={tone.fg} />
                <ChevronRight size={16} color={colors.textLight} />
              </Card>
            </Pressable>
          );
        })
      )}

      {farm.can_manage ? (
        <Button
          label="Delete farm"
          variant="danger"
          loading={deleteMutation.isPending}
          onPress={confirmDelete}
          style={{ marginTop: spacing.xl }}
        />
      ) : null}
    </ScrollView>
  );
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ width: "48%", marginBottom: spacing.md }}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, paddingBottom: 40 },
  card: { marginBottom: spacing.xl },
  title: { fontSize: 22, fontWeight: "800", color: colors.text },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 4 },
  meta: { fontSize: 13, color: colors.textMuted },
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
  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.text, marginBottom: spacing.sm },
  cropCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  cropName: { fontSize: 15, fontWeight: "700", color: colors.text },
});
