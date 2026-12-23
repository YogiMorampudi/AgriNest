import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { ChevronRight, MapPin, Plus, X } from "lucide-react-native";
import { useState } from "react";
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { createCrop, createFarm, listCrops, listFarms } from "../../src/api";
import {
  Badge,
  Button,
  Card,
  ChipRow,
  EmptyState,
  ErrorBanner,
  LoadingView,
  ScreenHeader,
  SegmentedControl,
  TextField,
} from "../../src/components/ui";
import { CROP_CATEGORIES, GROWTH_STAGES, humanize, orderStatusTone } from "../../src/format";
import { colors, radius, spacing } from "../../src/theme";

export default function FarmsTab() {
  const qc = useQueryClient();
  const [section, setSection] = useState<"farms" | "crops">("farms");
  const [farmModal, setFarmModal] = useState(false);
  const [cropModal, setCropModal] = useState(false);
  const [formError, setFormError] = useState("");

  // Farm form
  const [farmName, setFarmName] = useState("");
  const [farmLocation, setFarmLocation] = useState("");
  const [farmArea, setFarmArea] = useState("");
  const [soilType, setSoilType] = useState("");
  const [waterSource, setWaterSource] = useState("");

  // Crop form
  const [cropFarmId, setCropFarmId] = useState<number | null>(null);
  const [cropName, setCropName] = useState("");
  const [cropVariety, setCropVariety] = useState("");
  const [cropCategory, setCropCategory] = useState("vegetable");
  const [cropStage, setCropStage] = useState("vegetative");
  const [cropArea, setCropArea] = useState("");
  const [cropNotes, setCropNotes] = useState("");

  const farmsQuery = useQuery({ queryKey: ["farms"], queryFn: listFarms });
  const cropsQuery = useQuery({ queryKey: ["crops"], queryFn: () => listCrops() });

  const farms = farmsQuery.data ?? [];
  const crops = cropsQuery.data ?? [];

  const farmMutation = useMutation({
    mutationFn: createFarm,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["farms"] });
      setFarmModal(false);
      setFarmName("");
      setFarmLocation("");
      setFarmArea("");
      setSoilType("");
      setWaterSource("");
      setFormError("");
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : "Could not create farm."),
  });

  const cropMutation = useMutation({
    mutationFn: createCrop,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["crops"] });
      void qc.invalidateQueries({ queryKey: ["farms"] });
      setCropModal(false);
      setCropName("");
      setCropVariety("");
      setCropArea("");
      setCropNotes("");
      setFormError("");
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : "Could not create crop."),
  });

  function openAdd() {
    setFormError("");
    if (section === "farms") {
      setFarmModal(true);
    } else {
      if (!cropFarmId && farms.length > 0) setCropFarmId(farms[0].id);
      setCropModal(true);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={farmsQuery.isRefetching || cropsQuery.isRefetching}
            onRefresh={() => {
              void farmsQuery.refetch();
              void cropsQuery.refetch();
            }}
            tintColor={colors.primary}
          />
        }
      >
        <ScreenHeader
          eyebrow="OPERATIONS"
          title="Farms & Crops"
          subtitle="Manage plots, acreage, and crop stages."
          right={
            <Pressable style={styles.addBtn} onPress={openAdd}>
              <Plus size={18} color={colors.white} />
              <Text style={styles.addBtnText}>Add</Text>
            </Pressable>
          }
        />

        <View style={{ marginBottom: spacing.lg }}>
          <SegmentedControl
            value={section}
            onChange={setSection}
            options={[
              { value: "farms", label: `Farms (${farms.length})` },
              { value: "crops", label: `Crops (${crops.length})` },
            ]}
          />
        </View>

        {section === "farms" ? (
          farmsQuery.isLoading ? (
            <LoadingView label="Loading farms..." />
          ) : farms.length === 0 ? (
            <EmptyState
              title="No farms yet"
              message="Add your first farm to start tracking acreage and crops."
              actionLabel="Add farm"
              onAction={() => setFarmModal(true)}
            />
          ) : (
            farms.map((farm) => (
              <Pressable
                key={farm.id}
                onPress={() => router.push(`/farms/${farm.id}`)}
                style={{ marginBottom: spacing.sm }}
              >
                <Card style={styles.itemCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{farm.name}</Text>
                    <View style={styles.metaRow}>
                      <MapPin size={13} color={colors.textMuted} />
                      <Text style={styles.itemMeta}>{farm.location || "Location not set"}</Text>
                    </View>
                    <View style={styles.tagRow}>
                      <Badge label={`${farm.land_area_acres} acres`} bg={colors.primarySoft} fg={colors.primary} />
                      <Badge label={`${farm.crop_count} crops`} bg={colors.infoSoft} fg={colors.info} />
                    </View>
                  </View>
                  <ChevronRight size={18} color={colors.textLight} />
                </Card>
              </Pressable>
            ))
          )
        ) : cropsQuery.isLoading ? (
          <LoadingView label="Loading crops..." />
        ) : crops.length === 0 ? (
          <EmptyState
            title="No crops yet"
            message={
              farms.length === 0
                ? "Create a farm first, then add crop records to it."
                : "Record your first crop to track growth stage and harvest dates."
            }
            actionLabel={farms.length === 0 ? "Add farm" : "Add crop"}
            onAction={() => (farms.length === 0 ? setFarmModal(true) : openAdd())}
          />
        ) : (
          crops.map((crop) => {
            const tone = orderStatusTone(crop.status);
            return (
              <Pressable
                key={crop.id}
                onPress={() => router.push(`/crops/${crop.id}`)}
                style={{ marginBottom: spacing.sm }}
              >
                <Card style={styles.itemCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{crop.name}</Text>
                    <Text style={styles.itemMeta}>
                      {crop.farm_name} • {crop.area_acres} acres
                    </Text>
                    <View style={styles.tagRow}>
                      <Badge label={crop.growth_stage_label || humanize(crop.growth_stage)} bg={colors.primarySoft} fg={colors.primary} />
                      <Badge label={humanize(crop.status)} bg={tone.bg} fg={tone.fg} />
                    </View>
                  </View>
                  <ChevronRight size={18} color={colors.textLight} />
                </Card>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {/* Add Farm Modal */}
      <Modal visible={farmModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Farm</Text>
              <Pressable onPress={() => setFarmModal(false)}><X size={20} color={colors.text} /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <ErrorBanner message={formError} />
              <TextField label="Farm name" value={farmName} onChangeText={setFarmName} placeholder="Green Valley Farm" />
              <TextField label="Location" value={farmLocation} onChangeText={setFarmLocation} placeholder="District, State" />
              <TextField label="Land area (acres)" value={farmArea} onChangeText={setFarmArea} keyboardType="decimal-pad" placeholder="5.5" />
              <TextField label="Soil type (optional)" value={soilType} onChangeText={setSoilType} placeholder="Loamy / Black cotton" />
              <TextField label="Water source (optional)" value={waterSource} onChangeText={setWaterSource} placeholder="Borewell / Canal" />
              <Button
                label="Create farm"
                loading={farmMutation.isPending}
                disabled={!farmName.trim() || !farmArea.trim()}
                onPress={() =>
                  farmMutation.mutate({
                    name: farmName.trim(),
                    location: farmLocation.trim(),
                    land_area_acres: farmArea.trim(),
                    soil_type: soilType.trim(),
                    water_source: waterSource.trim(),
                  })
                }
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Add Crop Modal */}
      <Modal visible={cropModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Crop</Text>
              <Pressable onPress={() => setCropModal(false)}><X size={20} color={colors.text} /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <ErrorBanner message={formError} />
              <Text style={styles.pickerLabel}>Farm</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow
                  value={String(cropFarmId ?? "")}
                  onChange={(v) => setCropFarmId(Number(v))}
                  options={farms.map((f) => ({ value: String(f.id), label: f.name }))}
                />
              </View>
              <TextField label="Crop name" value={cropName} onChangeText={setCropName} placeholder="Tomatoes" />
              <TextField label="Variety (optional)" value={cropVariety} onChangeText={setCropVariety} placeholder="Hybrid / Heirloom" />
              <Text style={styles.pickerLabel}>Category</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow value={cropCategory} onChange={setCropCategory} options={CROP_CATEGORIES} />
              </View>
              <Text style={styles.pickerLabel}>Growth stage</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow value={cropStage} onChange={setCropStage} options={GROWTH_STAGES} />
              </View>
              <TextField label="Area (acres)" value={cropArea} onChangeText={setCropArea} keyboardType="decimal-pad" placeholder="1.5" />
              <TextField label="Notes (optional)" value={cropNotes} onChangeText={setCropNotes} multiline placeholder="Irrigation schedule or observations" />
              <Button
                label="Add crop"
                loading={cropMutation.isPending}
                disabled={!cropFarmId || !cropName.trim() || !cropArea.trim()}
                onPress={() => {
                  if (!cropFarmId) return;
                  cropMutation.mutate({
                    farm: cropFarmId,
                    name: cropName.trim(),
                    variety: cropVariety.trim(),
                    category: cropCategory,
                    growth_stage: cropStage,
                    area_acres: cropArea.trim(),
                    notes: cropNotes.trim(),
                  });
                }}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: 32 },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.full,
  },
  addBtnText: { color: colors.white, fontSize: 13, fontWeight: "700" },
  itemCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  itemTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3 },
  itemMeta: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  pickerLabel: { fontSize: 12, fontWeight: "600", color: colors.textSecondary, marginBottom: 6 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.xl,
    maxHeight: "88%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.lg,
  },
  modalTitle: { fontSize: 20, fontWeight: "800", color: colors.text },
});
