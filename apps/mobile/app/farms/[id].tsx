import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import {
  ChevronRight,
  ClipboardList,
  Droplets,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  X,
} from "lucide-react-native";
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
  addFarmMember,
  createActivity,
  createCrop,
  deleteFarm,
  getFarm,
  listActivities,
  listCrops,
  listFarmMembers,
  removeFarmMember,
  updateFarm,
  updateFarmMemberRole,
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
  ACTIVITY_TYPES,
  CROP_CATEGORIES,
  CROP_STATUSES,
  FARM_ROLES,
  GROWTH_STAGES,
  formatDate,
  formatINR,
  humanize,
  orderStatusTone,
  todayISO,
} from "../../src/format";
import { radius, spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";
import type { FarmMember, SelectedUploadFile } from "../../src/types";

export default function FarmDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [workerEmail, setWorkerEmail] = useState("");
  const [workerRole, setWorkerRole] = useState("farm_worker");
  const [editingMember, setEditingMember] = useState<FarmMember | null>(null);
  const [memberRoleDraft, setMemberRoleDraft] = useState("farm_worker");

  // Edit Farm modal
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editArea, setEditArea] = useState("");
  const [editSoil, setEditSoil] = useState("");
  const [editWater, setEditWater] = useState("");
  const [editIrrigation, setEditIrrigation] = useState("");
  const [editCover, setEditCover] = useState<SelectedUploadFile | null>(null);
  const [editUploadPct, setEditUploadPct] = useState<number | null>(null);
  const [editError, setEditError] = useState("");

  // Quick Add Crop modal
  const [cropOpen, setCropOpen] = useState(false);
  const [cropName, setCropName] = useState("");
  const [cropVariety, setCropVariety] = useState("");
  const [cropCategory, setCropCategory] = useState("vegetable");
  const [cropStatus, setCropStatus] = useState("active");
  const [cropStage, setCropStage] = useState("vegetative");
  const [cropArea, setCropArea] = useState("");
  const [cropPlants, setCropPlants] = useState("");
  const [cropPlantedOn, setCropPlantedOn] = useState("");
  const [cropHarvestOn, setCropHarvestOn] = useState("");
  const [cropNotes, setCropNotes] = useState("");
  const [cropError, setCropError] = useState("");

  // Quick Log Activity modal
  const [actOpen, setActOpen] = useState(false);
  const [actType, setActType] = useState("irrigation");
  const [actCropId, setActCropId] = useState("");
  const [actTitle, setActTitle] = useState("");
  const [actDate, setActDate] = useState(todayISO());
  const [actQty, setActQty] = useState("");
  const [actUnit, setActUnit] = useState("");
  const [actCost, setActCost] = useState("");
  const [actNotes, setActNotes] = useState("");
  const [actError, setActError] = useState("");

  const farmQuery = useQuery({ queryKey: ["farm", id], queryFn: () => getFarm(id!), enabled: Boolean(id) });
  const cropsQuery = useQuery({ queryKey: ["crops", "farm", id], queryFn: () => listCrops(id!), enabled: Boolean(id) });
  const membersQuery = useQuery({ queryKey: ["farm-members", id], queryFn: () => listFarmMembers(id!), enabled: Boolean(id) });
  const activitiesQuery = useQuery({
    queryKey: ["activities", "farm", id],
    queryFn: () => listActivities({ farm: id! }),
    enabled: Boolean(id),
  });

  const editFarmMutation = useMutation({
    mutationFn: () =>
      updateFarm(
        id!,
        {
          name: editName.trim(),
          location: editLocation.trim(),
          land_area_acres: editArea.trim(),
          soil_type: editSoil.trim(),
          water_source: editWater.trim(),
          irrigation_type: editIrrigation.trim(),
        },
        editCover,
        editCover ? (p) => setEditUploadPct(p) : undefined,
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["farm", id] });
      void qc.invalidateQueries({ queryKey: ["farms"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      setEditOpen(false);
      setEditCover(null);
      setEditUploadPct(null);
      setSuccess("Farm details updated.");
      setError("");
    },
    onError: (err) => {
      setEditUploadPct(null);
      setEditError(err instanceof Error ? err.message : "Could not update farm.");
    },
  });

  const addCropMutation = useMutation({
    mutationFn: () =>
      createCrop({
        farm: id!,
        name: cropName.trim(),
        variety: cropVariety.trim(),
        category: cropCategory,
        status: cropStatus,
        growth_stage: cropStage,
        area_acres: cropArea.trim(),
        plant_count: cropPlants.trim() ? Number(cropPlants.trim()) : null,
        planted_on: cropPlantedOn.trim() || null,
        expected_harvest_on: cropHarvestOn.trim() || null,
        notes: cropNotes.trim(),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["crops"] });
      void qc.invalidateQueries({ queryKey: ["farm", id] });
      void qc.invalidateQueries({ queryKey: ["farms"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      void qc.invalidateQueries({ queryKey: ["activities"] });
      setCropOpen(false);
      setCropName("");
      setCropVariety("");
      setCropArea("");
      setCropPlants("");
      setCropNotes("");
      setSuccess("Crop added to farm.");
      setError("");
    },
    onError: (err) => setCropError(err instanceof Error ? err.message : "Could not add crop."),
  });

  const addActMutation = useMutation({
    mutationFn: () =>
      createActivity({
        farm: id!,
        crop: actCropId || null,
        activity_type: actType,
        title: actTitle.trim(),
        description: actNotes.trim(),
        performed_on: actDate.trim() || todayISO(),
        quantity: actQty.trim() || null,
        unit: actUnit.trim(),
        cost: actCost.trim() || null,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["activities"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      setActOpen(false);
      setActTitle("");
      setActQty("");
      setActCost("");
      setActNotes("");
      setSuccess("Activity logged for this farm.");
      setError("");
    },
    onError: (err) => setActError(err instanceof Error ? err.message : "Could not log activity."),
  });

  const addMemberMutation = useMutation({
    mutationFn: () => addFarmMember(id!, { email: workerEmail.trim().toLowerCase(), role: workerRole }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["farm-members", id] });
      void qc.invalidateQueries({ queryKey: ["farm", id] });
      void qc.invalidateQueries({ queryKey: ["farms"] });
      setWorkerEmail("");
      setSuccess("Team member added.");
      setError("");
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Could not add team member.");
      setSuccess("");
    },
  });

  const updateMemberMutation = useMutation({
    mutationFn: ({ membershipId, role }: { membershipId: number; role: string }) =>
      updateFarmMemberRole(id!, membershipId, role),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["farm-members", id] });
      setEditingMember(null);
      setSuccess("Team member role updated.");
      setError("");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not update role."),
  });

  const removeMemberMutation = useMutation({
    mutationFn: (membershipId: number) => removeFarmMember(id!, membershipId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["farm-members", id] });
      void qc.invalidateQueries({ queryKey: ["farm", id] });
      void qc.invalidateQueries({ queryKey: ["farms"] });
      setSuccess("Team member removed.");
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
      <View style={{ padding: spacing.lg, backgroundColor: colors.bg, flex: 1 }}>
        <ErrorBanner message={farmQuery.error instanceof Error ? farmQuery.error.message : "Farm not found."} />
      </View>
    );
  }

  const farm = farmQuery.data;
  const crops = cropsQuery.data ?? [];
  const members = membersQuery.data ?? [];
  const activities = activitiesQuery.data ?? [];

  function openEditModal() {
    setEditName(farm.name);
    setEditLocation(farm.location);
    setEditArea(farm.land_area_acres);
    setEditSoil(farm.soil_type);
    setEditWater(farm.water_source);
    setEditIrrigation(farm.irrigation_type);
    setEditCover(null);
    setEditUploadPct(null);
    setEditError("");
    setEditOpen(true);
  }

  const refreshing =
    farmQuery.isRefetching ||
    cropsQuery.isRefetching ||
    membersQuery.isRefetching ||
    activitiesQuery.isRefetching;

  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40, backgroundColor: colors.bg }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void farmQuery.refetch();
            void cropsQuery.refetch();
            void membersQuery.refetch();
            void activitiesQuery.refetch();
          }}
          tintColor={colors.primary}
        />
      }
    >
      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <Card style={{ marginBottom: spacing.lg }}>
        {farm.has_cover_image ? (
          <View style={{ marginBottom: spacing.md }}>
            <PrivateApiImage
              path={`/api/v1/farms/${farm.id}/cover-image/`}
              hasPhoto={farm.has_cover_image}
              height={170}
              hidePlaceholder
            />
          </View>
        ) : null}

        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 22, fontWeight: "800", color: colors.text }}>{farm.name}</Text>
            <View style={styles.metaRow}>
              <MapPin size={14} color={colors.textMuted} />
              <Text style={{ fontSize: 13, color: colors.textMuted }}>{farm.location || "Location not set"}</Text>
            </View>
          </View>
          {farm.can_manage ? (
            <Pressable
              onPress={openEditModal}
              style={[styles.iconPill, { backgroundColor: colors.primarySoft }]}
              accessibilityLabel="Edit farm"
            >
              <Pencil size={16} color={colors.primary} />
            </Pressable>
          ) : null}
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

        <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs }}>
          <Button
            label="Log Irrigation"
            variant="secondary"
            compact
            onPress={() => {
              setActType("irrigation");
              setActTitle(`Irrigation — ${farm.name}`);
              setActCropId("");
              setActDate(todayISO());
              setActError("");
              setActOpen(true);
            }}
            style={{ flex: 1 }}
          />
          {farm.can_manage ? (
            <Button
              label="+ Add Crop"
              compact
              onPress={() => {
                setCropError("");
                setCropOpen(true);
              }}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
      </Card>

      {/* Crops */}
      <View style={styles.rowBetween}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Crops ({crops.length})</Text>
        {farm.can_manage ? (
          <Pressable
            onPress={() => {
              setCropError("");
              setCropOpen(true);
            }}
            style={{ flexDirection: "row", alignItems: "center", gap: 4, marginBottom: spacing.sm }}
          >
            <Plus size={14} color={colors.primary} />
            <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary }}>Add crop</Text>
          </Pressable>
        ) : null}
      </View>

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
                      {crop.plant_count != null ? ` • ${crop.plant_count} plants` : ""}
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

      {/* Farm Activities */}
      <View style={styles.rowBetween}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Operations &amp; Irrigation Logs ({activities.length})
        </Text>
        <Pressable
          onPress={() => {
            setActType("fertilization");
            setActTitle("");
            setActCropId("");
            setActDate(todayISO());
            setActError("");
            setActOpen(true);
          }}
          style={{ flexDirection: "row", alignItems: "center", gap: 4, marginBottom: spacing.sm }}
        >
          <ClipboardList size={14} color={colors.primary} />
          <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary }}>Log activity</Text>
        </Pressable>
      </View>

      {activities.length === 0 ? (
        <Card style={{ marginBottom: spacing.lg }}>
          <Text style={{ fontSize: 13, color: colors.textMuted }}>
            No operations logged on this farm yet.
          </Text>
        </Card>
      ) : (
        <View style={{ marginBottom: spacing.lg }}>
          {activities.slice(0, 5).map((act) => (
            <Card key={act.id} style={{ marginBottom: spacing.sm, gap: 4 }}>
              <View style={styles.rowBetween}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text, flex: 1 }}>
                  {act.title}
                </Text>
                <Badge label={act.activity_type_label} bg={colors.primarySoft} fg={colors.primary} />
              </View>
              <Text style={{ fontSize: 12, color: colors.textMuted }}>
                {formatDate(act.performed_on)}
                {act.crop_name ? ` • ${act.crop_name}` : ""}
                {act.quantity ? ` • ${act.quantity} ${act.unit}` : ""}
                {act.cost ? ` • ${formatINR(act.cost)}` : ""}
              </Text>
            </Card>
          ))}
        </View>
      )}

      {/* Workers / Team Management */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Workers &amp; Team ({members.length})</Text>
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
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Pressable
                hitSlop={8}
                onPress={() => {
                  setEditingMember(m);
                  setMemberRoleDraft(m.role);
                }}
                accessibilityLabel={`Change role for ${m.full_name}`}
              >
                <Pencil size={15} color={colors.primary} />
              </Pressable>
              <Pressable
                hitSlop={8}
                onPress={() =>
                  Alert.alert("Remove member?", `Remove ${m.full_name} from ${farm.name}?`, [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Remove",
                      style: "destructive",
                      onPress: () => removeMemberMutation.mutate(m.id),
                    },
                  ])
                }
                accessibilityLabel={`Remove ${m.full_name}`}
              >
                <Trash2 size={16} color={colors.danger} />
              </Pressable>
            </View>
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

      {/* Edit Farm Modal */}
      <Modal visible={editOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: colors.bg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Edit Farm Details</Text>
              <Pressable onPress={() => setEditOpen(false)}>
                <X size={20} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <ErrorBanner message={editError} />
              <SinglePhotoPicker
                label="Farm cover photo (optional)"
                file={editCover}
                onChange={setEditCover}
                onError={setEditError}
                uploadProgress={editUploadPct}
              />
              <TextField label="Farm name" value={editName} onChangeText={setEditName} />
              <TextField label="Location" value={editLocation} onChangeText={setEditLocation} />
              <TextField
                label="Land area (acres)"
                value={editArea}
                onChangeText={setEditArea}
                keyboardType="decimal-pad"
              />
              <TextField
                label="Soil type (optional)"
                value={editSoil}
                onChangeText={setEditSoil}
                placeholder="Loamy / Clay / Red soil"
              />
              <TextField
                label="Water source (optional)"
                value={editWater}
                onChangeText={setEditWater}
                placeholder="Borewell / Canal / Rainfed"
              />
              <TextField
                label="Irrigation type (optional)"
                value={editIrrigation}
                onChangeText={setEditIrrigation}
                placeholder="Drip / Sprinkler / Flood"
              />
              <Button
                label="Save Farm Changes"
                loading={editFarmMutation.isPending}
                disabled={!editName.trim() || !editLocation.trim() || !editArea.trim()}
                onPress={() => editFarmMutation.mutate()}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Edit Member Role Modal */}
      <Modal visible={editingMember !== null} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: colors.bg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Change Role: {editingMember?.full_name}
              </Text>
              <Pressable onPress={() => setEditingMember(null)}>
                <X size={20} color={colors.text} />
              </Pressable>
            </View>
            <View style={{ marginBottom: spacing.lg }}>
              <ChipRow value={memberRoleDraft} onChange={setMemberRoleDraft} options={FARM_ROLES} />
            </View>
            <Button
              label="Save Role"
              loading={updateMemberMutation.isPending}
              onPress={() =>
                editingMember &&
                updateMemberMutation.mutate({
                  membershipId: editingMember.id,
                  role: memberRoleDraft,
                })
              }
            />
          </View>
        </View>
      </Modal>

      {/* Quick Add Crop Modal */}
      <Modal visible={cropOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: colors.bg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Add Crop to {farm.name}</Text>
              <Pressable onPress={() => setCropOpen(false)}>
                <X size={20} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <ErrorBanner message={cropError} />
              <TextField label="Crop name" value={cropName} onChangeText={setCropName} placeholder="Tomatoes" />
              <TextField label="Variety (optional)" value={cropVariety} onChangeText={setCropVariety} placeholder="Hybrid" />
              <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Category</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow value={cropCategory} onChange={setCropCategory} options={CROP_CATEGORIES} />
              </View>
              <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Status</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow value={cropStatus} onChange={setCropStatus} options={CROP_STATUSES} />
              </View>
              <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Growth Stage</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow value={cropStage} onChange={setCropStage} options={GROWTH_STAGES} />
              </View>
              <TextField
                label="Area (acres)"
                value={cropArea}
                onChangeText={setCropArea}
                keyboardType="decimal-pad"
                placeholder="1.5"
              />
              <TextField
                label="Plant / tree count (optional)"
                value={cropPlants}
                onChangeText={setCropPlants}
                keyboardType="number-pad"
                placeholder="500"
              />
              <TextField
                label="Planted date (YYYY-MM-DD, optional)"
                value={cropPlantedOn}
                onChangeText={setCropPlantedOn}
                placeholder={todayISO()}
              />
              <TextField
                label="Expected harvest (YYYY-MM-DD, optional)"
                value={cropHarvestOn}
                onChangeText={setCropHarvestOn}
                placeholder="2027-03-15"
              />
              <TextField label="Notes (optional)" value={cropNotes} onChangeText={setCropNotes} multiline />
              <Button
                label="Add Crop"
                loading={addCropMutation.isPending}
                disabled={!cropName.trim() || !cropArea.trim()}
                onPress={() => addCropMutation.mutate()}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Quick Log Activity Modal */}
      <Modal visible={actOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: colors.bg }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Droplets size={18} color={colors.primary} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>Log Activity</Text>
              </View>
              <Pressable onPress={() => setActOpen(false)}>
                <X size={20} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <ErrorBanner message={actError} />
              <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Activity Type</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow
                  value={actType}
                  onChange={setActType}
                  options={ACTIVITY_TYPES.filter((a) => a.value !== "")}
                />
              </View>
              {crops.length > 0 ? (
                <View style={{ marginBottom: spacing.md }}>
                  <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Crop (optional)</Text>
                  <ChipRow
                    value={actCropId}
                    onChange={setActCropId}
                    options={[
                      { value: "", label: "Whole Farm" },
                      ...crops.map((c) => ({ value: c.id, label: c.name })),
                    ]}
                  />
                </View>
              ) : null}
              <TextField label="Title" value={actTitle} onChangeText={setActTitle} placeholder="Drip irrigation cycle" />
              <TextField label="Date (YYYY-MM-DD)" value={actDate} onChangeText={setActDate} />
              <TextField label="Quantity (optional)" value={actQty} onChangeText={setActQty} keyboardType="decimal-pad" />
              <TextField label="Unit (optional)" value={actUnit} onChangeText={setActUnit} placeholder="L / kg / hrs" />
              <TextField label="Cost ₹ (optional)" value={actCost} onChangeText={setActCost} keyboardType="decimal-pad" />
              <TextField label="Notes (optional)" value={actNotes} onChangeText={setActNotes} multiline />
              <Button
                label="Save Activity"
                loading={addActMutation.isPending}
                disabled={!actTitle.trim()}
                onPress={() => addActMutation.mutate()}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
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
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  iconPill: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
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
  rowCard: { flexDirection: "row", alignItems: "center", gap: 8 },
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
