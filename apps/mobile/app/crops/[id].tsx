import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Pencil, Plus, Sprout, Store, Trash2, X } from "lucide-react-native";
import { useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  createCropStage,
  deleteCrop,
  deleteCropStage,
  getCrop,
  listCropStages,
  updateCrop,
} from "../../src/api";
import { PrivateApiImage } from "../../src/components/listing-photo";
import { SinglePhotoPicker } from "../../src/components/media-picker";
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
import {
  CROP_CATEGORIES,
  CROP_STATUSES,
  GROWTH_STAGES,
  HEALTH_STATUSES,
  formatDate,
  humanize,
  orderStatusTone,
  todayISO,
} from "../../src/format";
import { radius, spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";
import type { SelectedUploadFile } from "../../src/types";

export default function CropDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Edit crop modal
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState("vegetable");
  const [editVariety, setEditVariety] = useState("");
  const [editArea, setEditArea] = useState("");
  const [editPlants, setEditPlants] = useState("");
  const [editStatus, setEditStatus] = useState("active");
  const [editStage, setEditStage] = useState("vegetative");
  const [editPlantedOn, setEditPlantedOn] = useState("");
  const [editHarvestOn, setEditHarvestOn] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editPhoto, setEditPhoto] = useState<SelectedUploadFile | null>(null);
  const [editUploadPct, setEditUploadPct] = useState<number | null>(null);
  const [editError, setEditError] = useState("");

  // Stage observation modal
  const [stageOpen, setStageOpen] = useState(false);
  const [obsStage, setObsStage] = useState("vegetative");
  const [obsHealth, setObsHealth] = useState("healthy");
  const [obsDate, setObsDate] = useState(todayISO());
  const [obsPlants, setObsPlants] = useState("");
  const [obsNotes, setObsNotes] = useState("");
  const [obsPhoto, setObsPhoto] = useState<SelectedUploadFile | null>(null);
  const [obsUploadPct, setObsUploadPct] = useState<number | null>(null);
  const [obsError, setObsError] = useState("");

  const cropQuery = useQuery({
    queryKey: ["crop", id],
    queryFn: () => getCrop(id!),
    enabled: Boolean(id),
  });

  const stagesQuery = useQuery({
    queryKey: ["crop-stages", id],
    queryFn: () => listCropStages(id!),
    enabled: Boolean(id),
  });

  const quickUpdateMutation = useMutation({
    mutationFn: (patch: { growth_stage?: string; status?: string }) => updateCrop(id!, patch),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["crop", id] });
      void qc.invalidateQueries({ queryKey: ["crops"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      void qc.invalidateQueries({ queryKey: ["activities"] });
      setSuccess("Crop updated.");
      setError("");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not update crop."),
  });

  const editMutation = useMutation({
    mutationFn: () =>
      updateCrop(
        id!,
        {
          name: editName.trim(),
          category: editCategory,
          variety: editVariety.trim(),
          area_acres: editArea.trim(),
          plant_count: editPlants.trim() ? Number(editPlants.trim()) : null,
          status: editStatus,
          growth_stage: editStage,
          planted_on: editPlantedOn.trim() || null,
          expected_harvest_on: editHarvestOn.trim() || null,
          notes: editNotes.trim(),
        },
        editPhoto,
        editPhoto ? (p) => setEditUploadPct(p) : undefined,
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["crop", id] });
      void qc.invalidateQueries({ queryKey: ["crops"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      setEditOpen(false);
      setEditPhoto(null);
      setEditUploadPct(null);
      setSuccess("Crop details updated.");
      setError("");
    },
    onError: (err) => {
      setEditUploadPct(null);
      setEditError(err instanceof Error ? err.message : "Could not update crop.");
    },
  });

  const addStageMutation = useMutation({
    mutationFn: () =>
      createCropStage(
        id!,
        {
          stage: obsStage,
          health_status: obsHealth,
          observed_on: obsDate.trim() || todayISO(),
          plant_count: obsPlants.trim() ? Number(obsPlants.trim()) : null,
          notes: obsNotes.trim(),
        },
        obsPhoto,
        obsPhoto ? (p) => setObsUploadPct(p) : undefined,
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["crop", id] });
      void qc.invalidateQueries({ queryKey: ["crop-stages", id] });
      void qc.invalidateQueries({ queryKey: ["crops"] });
      void qc.invalidateQueries({ queryKey: ["activities"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      setStageOpen(false);
      setObsNotes("");
      setObsPhoto(null);
      setObsUploadPct(null);
      setObsError("");
      setSuccess("Growth stage observation recorded.");
      setError("");
    },
    onError: (err) => {
      setObsUploadPct(null);
      setObsError(err instanceof Error ? err.message : "Could not save stage observation.");
    },
  });

  const deleteStageMutation = useMutation({
    mutationFn: (logId: string) => deleteCropStage(id!, logId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["crop", id] });
      void qc.invalidateQueries({ queryKey: ["crop-stages", id] });
      void qc.invalidateQueries({ queryKey: ["crops"] });
      setSuccess("Stage log removed.");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not delete stage log."),
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteCrop(id!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["crops"] });
      void qc.invalidateQueries({ queryKey: ["farms"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      router.back();
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not delete crop."),
  });

  if (cropQuery.isLoading) return <LoadingView label="Loading crop..." />;
  if (cropQuery.isError || !cropQuery.data) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg, flex: 1 }]}>
        <ErrorBanner message={cropQuery.error instanceof Error ? cropQuery.error.message : "Crop not found."} />
      </View>
    );
  }

  const crop = cropQuery.data;
  const stageLogs = stagesQuery.data ?? [];
  const tone = orderStatusTone(crop.status, colors);

  function openEdit() {
    setEditName(crop.name);
    setEditCategory(crop.category);
    setEditVariety(crop.variety);
    setEditArea(crop.area_acres);
    setEditPlants(crop.plant_count !== null ? String(crop.plant_count) : "");
    setEditStatus(crop.status);
    setEditStage(crop.growth_stage);
    setEditPlantedOn(crop.planted_on ?? "");
    setEditHarvestOn(crop.expected_harvest_on ?? "");
    setEditNotes(crop.notes);
    setEditPhoto(null);
    setEditUploadPct(null);
    setEditError("");
    setEditOpen(true);
  }

  function openStageModal() {
    setObsStage(crop.growth_stage);
    setObsHealth("healthy");
    setObsDate(todayISO());
    setObsPlants(crop.plant_count !== null ? String(crop.plant_count) : "");
    setObsNotes("");
    setObsPhoto(null);
    setObsUploadPct(null);
    setObsError("");
    setStageOpen(true);
  }

  function confirmDelete() {
    Alert.alert("Delete crop?", `Remove ${crop.name} from ${crop.farm_name}?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => deleteMutation.mutate() },
    ]);
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.container, { backgroundColor: colors.bg }]}
      refreshControl={
        <RefreshControl
          refreshing={cropQuery.isRefetching || stagesQuery.isRefetching}
          onRefresh={() => {
            void cropQuery.refetch();
            void stagesQuery.refetch();
          }}
          tintColor={colors.primary}
        />
      }
    >
      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <Card style={styles.card}>
        {crop.has_photo ? (
          <View style={{ marginBottom: spacing.md }}>
            <PrivateApiImage
              path={`/api/v1/crops/${crop.id}/photo/`}
              hasPhoto={crop.has_photo}
              height={170}
              hidePlaceholder
            />
          </View>
        ) : null}

        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.text }]}>{crop.name}</Text>
            <Text style={[styles.meta, { color: colors.textMuted }]}>
              {crop.farm_name} {crop.variety ? `• ${crop.variety}` : ""}
            </Text>
          </View>
          {crop.can_manage ? (
            <Pressable
              onPress={openEdit}
              style={[styles.iconPill, { backgroundColor: colors.primarySoft }]}
              accessibilityLabel="Edit crop"
            >
              <Pencil size={16} color={colors.primary} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.badges}>
          <Badge label={humanize(crop.status)} bg={tone.bg} fg={tone.fg} />
          <Badge
            label={crop.category_label || humanize(crop.category)}
            bg={colors.bgSubtle}
            fg={colors.textSecondary}
          />
          <Badge label={`${crop.area_acres} acres`} bg={colors.primarySoft} fg={colors.primary} />
        </View>

        <View style={[styles.grid, { borderTopColor: colors.border }]}>
          <Info label="Planted on" value={formatDate(crop.planted_on)} />
          <Info label="Expected harvest" value={formatDate(crop.expected_harvest_on)} />
          <Info label="Growth stage" value={crop.growth_stage_label || humanize(crop.growth_stage)} />
          <Info
            label="Plants / trees"
            value={crop.plant_count !== null ? crop.plant_count.toLocaleString("en-IN") : "—"}
          />
          <Info label="Stage logs" value={String(crop.stage_log_count)} />
        </View>

        {crop.notes ? (
          <View style={[styles.notesBox, { borderTopColor: colors.border }]}>
            <Text style={[styles.infoLabel, { color: colors.textMuted }]}>Notes</Text>
            <Text style={[styles.notesText, { color: colors.textSecondary }]}>{crop.notes}</Text>
          </View>
        ) : null}

        <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm }}>
          {crop.can_manage && crop.status !== "harvested" ? (
            <Button
              label="Mark Harvested"
              compact
              loading={quickUpdateMutation.isPending}
              onPress={() =>
                quickUpdateMutation.mutate({ status: "harvested", growth_stage: "harvested" })
              }
              style={{ flex: 1 }}
            />
          ) : null}
          <Button
            label="Sell on Market"
            variant="secondary"
            compact
            onPress={() =>
              router.push({
                pathname: "/(tabs)/market",
                params: {
                  sellFarmId: crop.farm,
                  sellCropId: crop.id,
                  sellTitle: crop.name,
                  sellVariety: crop.variety || "",
                },
              })
            }
            style={{ flex: 1 }}
          />
        </View>
      </Card>

      {crop.can_manage ? (
        <Card style={styles.card}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Quick update growth stage</Text>
          <ChipRow
            value={crop.growth_stage}
            onChange={(next) => quickUpdateMutation.mutate({ growth_stage: next })}
            options={GROWTH_STAGES}
          />
        </Card>
      ) : null}

      {/* Growth Stage & Plant Health Logs */}
      <View style={styles.rowBetween}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Growth &amp; Plant Logs ({stageLogs.length})
        </Text>
        {crop.can_manage ? (
          <Pressable
            onPress={openStageModal}
            style={{ flexDirection: "row", alignItems: "center", gap: 4, marginBottom: spacing.sm }}
          >
            <Plus size={14} color={colors.primary} />
            <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary }}>Record Log</Text>
          </Pressable>
        ) : null}
      </View>

      {stagesQuery.isLoading ? (
        <LoadingView label="Loading growth logs..." />
      ) : stageLogs.length === 0 ? (
        <Card style={styles.card}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Sprout size={16} color={colors.textMuted} />
            <Text style={{ fontSize: 13, color: colors.textMuted, flex: 1 }}>
              No growth stage observations logged yet.
            </Text>
          </View>
        </Card>
      ) : (
        <View style={{ marginBottom: spacing.lg }}>
          {stageLogs.map((log) => {
            const healthTone = orderStatusTone(log.health_status, colors);
            return (
              <Card key={log.id} style={{ marginBottom: spacing.sm, gap: 6 }}>
                <View style={styles.rowBetween}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text, flex: 1 }}>
                    {log.stage_label}
                  </Text>
                  <Badge
                    label={log.health_status_label || humanize(log.health_status)}
                    bg={healthTone.bg}
                    fg={healthTone.fg}
                  />
                  {crop.can_manage ? (
                    <Pressable
                      hitSlop={8}
                      onPress={() => deleteStageMutation.mutate(log.id)}
                      accessibilityLabel="Delete stage log"
                    >
                      <Trash2 size={15} color={colors.danger} />
                    </Pressable>
                  ) : null}
                </View>
                <Text style={{ fontSize: 12, color: colors.textMuted }}>
                  {formatDate(log.observed_on)}
                  {log.plant_count !== null ? ` • ${log.plant_count.toLocaleString("en-IN")} plants` : ""}
                  {` • ${log.recorded_by_name}`}
                </Text>
                {log.notes ? (
                  <Text style={{ fontSize: 12, color: colors.textSecondary, lineHeight: 18 }}>
                    {log.notes}
                  </Text>
                ) : null}
                {log.has_photo ? (
                  <PrivateApiImage
                    path={`/api/v1/crops/${crop.id}/stages/${log.id}/photo/`}
                    hasPhoto={log.has_photo}
                    height={140}
                    hidePlaceholder
                  />
                ) : null}
              </Card>
            );
          })}
        </View>
      )}

      {crop.can_manage ? (
        <Button
          label="Delete crop"
          variant="danger"
          loading={deleteMutation.isPending}
          onPress={confirmDelete}
        />
      ) : null}

      {/* Edit Crop Modal */}
      <Modal visible={editOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: colors.bg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Edit Crop Details</Text>
              <Pressable onPress={() => setEditOpen(false)}>
                <X size={20} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <ErrorBanner message={editError} />
              <SinglePhotoPicker
                label="Crop photo (optional)"
                file={editPhoto}
                onChange={setEditPhoto}
                onError={setEditError}
                uploadProgress={editUploadPct}
              />
              <TextField label="Crop name" value={editName} onChangeText={setEditName} />
              <TextField label="Variety (optional)" value={editVariety} onChangeText={setEditVariety} />
              <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Category</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow value={editCategory} onChange={setEditCategory} options={CROP_CATEGORIES} />
              </View>
              <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Growing Status</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow value={editStatus} onChange={setEditStatus} options={CROP_STATUSES} />
              </View>
              <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Growth Stage</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow value={editStage} onChange={setEditStage} options={GROWTH_STAGES} />
              </View>
              <TextField
                label="Area (acres)"
                value={editArea}
                onChangeText={setEditArea}
                keyboardType="decimal-pad"
              />
              <TextField
                label="Plant / tree count (optional)"
                value={editPlants}
                onChangeText={setEditPlants}
                keyboardType="number-pad"
              />
              <TextField
                label="Planted on (YYYY-MM-DD, optional)"
                value={editPlantedOn}
                onChangeText={setEditPlantedOn}
              />
              <TextField
                label="Expected harvest on (YYYY-MM-DD, optional)"
                value={editHarvestOn}
                onChangeText={setEditHarvestOn}
              />
              <TextField label="Notes (optional)" value={editNotes} onChangeText={setEditNotes} multiline />
              <Button
                label="Save Changes"
                loading={editMutation.isPending}
                disabled={!editName.trim() || !editArea.trim()}
                onPress={() => editMutation.mutate()}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Record Stage Observation Modal */}
      <Modal visible={stageOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: colors.bg }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Store size={18} color={colors.primary} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>Record Growth Observation</Text>
              </View>
              <Pressable onPress={() => setStageOpen(false)}>
                <X size={20} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <ErrorBanner message={obsError} />
              <SinglePhotoPicker
                label="Observation photo (optional)"
                file={obsPhoto}
                onChange={setObsPhoto}
                onError={setObsError}
                uploadProgress={obsUploadPct}
              />
              <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Growth Stage</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow value={obsStage} onChange={setObsStage} options={GROWTH_STAGES} />
              </View>
              <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Health Status</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow value={obsHealth} onChange={setObsHealth} options={HEALTH_STATUSES} />
              </View>
              <TextField
                label="Observed date (YYYY-MM-DD)"
                value={obsDate}
                onChangeText={setObsDate}
                placeholder={todayISO()}
              />
              <TextField
                label="Plant / tree count (optional)"
                value={obsPlants}
                onChangeText={setObsPlants}
                keyboardType="number-pad"
              />
              <TextField
                label="Field notes (optional)"
                value={obsNotes}
                onChangeText={setObsNotes}
                multiline
                placeholder="Flowering strong, pest-free..."
              />
              <Button
                label="Save Observation"
                loading={addStageMutation.isPending}
                onPress={() => addStageMutation.mutate()}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: "48%", marginBottom: spacing.md }}>
      <Text style={[styles.infoLabel, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[styles.infoValue, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, paddingBottom: 40, flexGrow: 1 },
  card: { marginBottom: spacing.lg },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  iconPill: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 22, fontWeight: "800" },
  meta: { fontSize: 13, marginTop: 3 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: spacing.md },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingTop: spacing.md,
    borderTopWidth: 1,
  },
  infoLabel: { fontSize: 11, fontWeight: "600", textTransform: "uppercase" },
  infoValue: { fontSize: 14, fontWeight: "700", marginTop: 2 },
  notesBox: {
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
  },
  notesText: { fontSize: 13, lineHeight: 19, marginTop: 4 },
  sectionTitle: { fontSize: 14, fontWeight: "700", marginBottom: spacing.sm },
  pickerLabel: { fontSize: 12, fontWeight: "600", marginBottom: 6 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  modalSheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.xl,
    maxHeight: "90%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.lg,
  },
  modalTitle: { fontSize: 19, fontWeight: "800" },
});
