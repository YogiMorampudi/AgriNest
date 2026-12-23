import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ChevronRight, MapPin, Trash2, UserPlus } from "lucide-react-native";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  addFarmMember,
  deleteFarm,
  getFarm,
  listCrops,
  listFarmMembers,
  removeFarmMember,
} from "../../src/api";
import {
  Badge,
  Button,
  Card,
  ChipRow,
  ErrorBanner,
  LoadingView,
  SuccessBanner,
  TextField,
} from "../../src/components/ui";
import { FARM_ROLES, formatDate, humanize, orderStatusTone } from "../../src/format";
import { spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";

export default function FarmDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [workerEmail, setWorkerEmail] = useState("");
  const [workerRole, setWorkerRole] = useState("farm_worker");

  const farmQuery = useQuery({ queryKey: ["farm", id], queryFn: () => getFarm(id!), enabled: Boolean(id) });
  const cropsQuery = useQuery({ queryKey: ["crops", "farm", id], queryFn: () => listCrops(id!), enabled: Boolean(id) });
  const membersQuery = useQuery({ queryKey: ["farm-members", id], queryFn: () => listFarmMembers(id!), enabled: Boolean(id) });

  const addMemberMutation = useMutation({
    mutationFn: () => addFarmMember(id!, { email: workerEmail.trim().toLowerCase(), role: workerRole }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["farm-members", id] });
      void qc.invalidateQueries({ queryKey: ["farm", id] });
      setWorkerEmail("");
      setSuccess("Team member added.");
      setError("");
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Could not add team member.");
      setSuccess("");
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: (membershipId: number) => removeFarmMember(id!, membershipId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["farm-members", id] });
      void qc.invalidateQueries({ queryKey: ["farm", id] });
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not remove member."),
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteFarm(id!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["farms"] });
      void qc.invalidateQueries({ queryKey: ["crops"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      router.back();
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not delete farm."),
  });

  if (farmQuery.isLoading) return <LoadingView label="Loading farm..." />;
  if (farmQuery.isError || !farmQuery.data) {
    return (
      <View style={{ padding: spacing.lg }}>
        <ErrorBanner message={farmQuery.error instanceof Error ? farmQuery.error.message : "Farm not found."} />
      </View>
    );
  }

  const farm = farmQuery.data;
  const crops = cropsQuery.data ?? [];
  const members = membersQuery.data ?? [];

  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40, backgroundColor: colors.bg }}
      keyboardShouldPersistTaps="handled"
    >
      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <Card style={{ marginBottom: spacing.lg }}>
        <Text style={{ fontSize: 22, fontWeight: "800", color: colors.text }}>{farm.name}</Text>
        <View style={styles.metaRow}>
          <MapPin size={14} color={colors.textMuted} />
          <Text style={{ fontSize: 13, color: colors.textMuted }}>{farm.location || "Location not set"}</Text>
        </View>
        <View style={styles.badges}>
          <Badge label={`${farm.land_area_acres} acres`} bg={colors.primarySoft} fg={colors.primary} />
          <Badge label={`${farm.crop_count} crops`} bg={colors.infoSoft} fg={colors.info} />
          <Badge label={`${farm.member_count} workers`} bg={colors.bgSubtle} fg={colors.textSecondary} />
        </View>
        <View style={[styles.grid, { borderTopColor: colors.border }]}>
          <InfoItem label="Soil type" value={farm.soil_type || "—"} />
          <InfoItem label="Water source" value={farm.water_source || "—"} />
          <InfoItem label="Irrigation" value={farm.irrigation_type || "—"} />
          <InfoItem label="Added" value={formatDate(farm.created_at)} />
        </View>
      </Card>

      <Text style={[styles.sectionTitle, { color: colors.text }]}>Crops ({crops.length})</Text>
      {crops.length === 0 ? (
        <Card style={{ marginBottom: spacing.lg }}>
          <Text style={{ fontSize: 13, color: colors.textMuted }}>No crops recorded on this farm yet.</Text>
        </Card>
      ) : (
        <View style={{ marginBottom: spacing.lg }}>
          {crops.map((crop) => {
            const tone = orderStatusTone(crop.status, colors);
            return (
              <Pressable key={crop.id} onPress={() => router.push(`/crops/${crop.id}`)} style={{ marginBottom: spacing.sm }}>
                <Card style={styles.rowCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>{crop.name}</Text>
                    <Text style={{ fontSize: 12, color: colors.textMuted }}>
                      {crop.area_acres} ac • {crop.growth_stage_label || humanize(crop.growth_stage)}
                    </Text>
                  </View>
                  <Badge label={humanize(crop.status)} bg={tone.bg} fg={tone.fg} />
                  <ChevronRight size={16} color={colors.textLight} />
                </Card>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* Workers / Team Management */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Workers & Team ({members.length})</Text>
      {members.map((m) => (
        <Card key={m.id} style={[styles.rowCard, { marginBottom: spacing.sm }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }}>
              {m.full_name} {m.is_owner ? "(Owner)" : ""}
            </Text>
            <Text style={{ fontSize: 12, color: colors.textMuted }}>{m.user_email}</Text>
          </View>
          <Badge label={humanize(m.role)} bg={colors.primarySoft} fg={colors.primary} />
          {farm.can_manage && !m.is_owner ? (
            <Pressable hitSlop={8} onPress={() => removeMemberMutation.mutate(m.id)}>
              <Trash2 size={16} color={colors.danger} />
            </Pressable>
          ) : null}
        </Card>
      ))}

      {farm.can_manage ? (
        <Card style={{ marginTop: spacing.sm, marginBottom: spacing.xl }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: spacing.sm }}>
            <UserPlus size={16} color={colors.primary} />
            <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }}>Add Worker / Member</Text>
          </View>
          <TextField
            label="Verified account email"
            value={workerEmail}
            onChangeText={setWorkerEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="worker@example.com"
          />
          <View style={{ marginBottom: spacing.md }}>
            <ChipRow value={workerRole} onChange={setWorkerRole} options={FARM_ROLES} />
          </View>
          <Button
            label="Add member"
            compact
            loading={addMemberMutation.isPending}
            disabled={!workerEmail.trim()}
            onPress={() => addMemberMutation.mutate()}
          />
        </Card>
      ) : null}

      {farm.can_manage ? (
        <Button
          label="Delete farm"
          variant="danger"
          loading={deleteMutation.isPending}
          onPress={() =>
            Alert.alert("Delete farm?", `This will permanently remove ${farm.name} and its crops.`, [
              { text: "Cancel", style: "cancel" },
              { text: "Delete", style: "destructive", onPress: () => deleteMutation.mutate() },
            ])
          }
        />
      ) : null}
    </ScrollView>
  );
}

function InfoItem({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: "48%", marginBottom: spacing.md }}>
      <Text style={{ fontSize: 11, fontWeight: "600", color: colors.textMuted, textTransform: "uppercase" }}>
        {label}
      </Text>
      <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text, marginTop: 2 }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 4 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: spacing.md },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingTop: spacing.md,
    borderTopWidth: 1,
  },
  sectionTitle: { fontSize: 15, fontWeight: "700", marginBottom: spacing.sm },
  rowCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
});
