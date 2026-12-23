import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { AlertTriangle, ChevronRight, MapPin, Plus, X } from "lucide-react-native";
import { useState } from "react";
import { Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  createActivity,
  createCrop,
  createFarm,
  createInventoryItem,
  listActivities,
  listCrops,
  listFarms,
  listInventory,
} from "../../src/api";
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
import {
  ACTIVITY_TYPES,
  CROP_CATEGORIES,
  GROWTH_STAGES,
  INVENTORY_CATEGORIES,
  formatDate,
  formatINR,
  humanize,
  orderStatusTone,
  todayISO,
} from "../../src/format";
import { radius, spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";

type Section = "farms" | "crops" | "activities" | "inventory";

export default function OperationsTab() {
  const qc = useQueryClient();
  const { colors } = useTheme();
  const [section, setSection] = useState<Section>("farms");
  const [actFilter, setActFilter] = useState("");
  const [invFilter, setInvFilter] = useState("");
  const [modal, setModal] = useState<Section | null>(null);
  const [formError, setFormError] = useState("");

  // Farm state
  const [farmName, setFarmName] = useState("");
  const [farmLocation, setFarmLocation] = useState("");
  const [farmArea, setFarmArea] = useState("");
  const [soilType, setSoilType] = useState("");
  const [waterSource, setWaterSource] = useState("");

  // Shared farm picker
  const [pickedFarmId, setPickedFarmId] = useState<string>("");

  // Crop state
  const [cropName, setCropName] = useState("");
  const [cropVariety, setCropVariety] = useState("");
  const [cropCategory, setCropCategory] = useState("vegetable");
  const [cropStage, setCropStage] = useState("vegetative");
  const [cropArea, setCropArea] = useState("");

  // Activity state
  const [actType, setActType] = useState("fertilization");
  const [actTitle, setActTitle] = useState("");
  const [actDate, setActDate] = useState(todayISO());
  const [actQty, setActQty] = useState("");
  const [actUnit, setActUnit] = useState("kg");
  const [actCost, setActCost] = useState("");

  // Inventory state
  const [invName, setInvName] = useState("");
  const [invCategory, setInvCategory] = useState("fertilizer");
  const [invQty, setInvQty] = useState("");
  const [invUnit, setInvUnit] = useState("kg");
  const [invReorder, setInvReorder] = useState("5");
  const [invPrice, setInvPrice] = useState("");

  const farmsQuery = useQuery({ queryKey: ["farms"], queryFn: listFarms });
  const cropsQuery = useQuery({ queryKey: ["crops"], queryFn: () => listCrops() });
  const activitiesQuery = useQuery({
    queryKey: ["activities", actFilter],
    queryFn: () => listActivities({ activity_type: actFilter }),
    enabled: section === "activities",
  });
  const inventoryQuery = useQuery({
    queryKey: ["inventory", invFilter],
    queryFn: () => listInventory({ category: invFilter }),
    enabled: section === "inventory",
  });

  const farms = farmsQuery.data ?? [];
  const crops = cropsQuery.data ?? [];
  const activities = activitiesQuery.data ?? [];
  const inventory = inventoryQuery.data ?? [];

  const ensureFarm = () => pickedFarmId || farms[0]?.id || "";

  const farmMutation = useMutation({
    mutationFn: createFarm,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["farms"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      setModal(null);
      setFarmName("");
      setFarmLocation("");
      setFarmArea("");
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : "Could not create farm."),
  });

  const cropMutation = useMutation({
    mutationFn: createCrop,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["crops"] });
      void qc.invalidateQueries({ queryKey: ["farms"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      setModal(null);
      setCropName("");
      setCropArea("");
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : "Could not create crop."),
  });

  const actMutation = useMutation({
    mutationFn: createActivity,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["activities"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      setModal(null);
      setActTitle("");
      setActQty("");
      setActCost("");
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : "Could not log activity."),
  });

  const invMutation = useMutation({
    mutationFn: createInventoryItem,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["inventory"] });
      setModal(null);
      setInvName("");
      setInvQty("");
      setInvPrice("");
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : "Could not add inventory item."),
  });

  const refreshing =
    farmsQuery.isRefetching ||
    cropsQuery.isRefetching ||
    activitiesQuery.isRefetching ||
    inventoryQuery.isRefetching;

  function openAdd() {
    setFormError("");
    if (section !== "farms" && farms.length === 0) {
      setModal("farms");
      return;
    }
    if (!pickedFarmId && farms[0]) setPickedFarmId(farms[0].id);
    setModal(section);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void farmsQuery.refetch();
              void cropsQuery.refetch();
              if (section === "activities") void activitiesQuery.refetch();
              if (section === "inventory") void inventoryQuery.refetch();
            }}
            tintColor={colors.primary}
          />
        }
      >
        <ScreenHeader
          eyebrow="FARM OPERATIONS"
          title="Operations"
          subtitle="Farms, crops, inputs, irrigation & harvest."
          right={
            <Pressable style={[styles.addBtn, { backgroundColor: colors.primary }]} onPress={openAdd}>
              <Plus size={18} color="#fff" />
              <Text style={styles.addBtnText}>Add</Text>
            </Pressable>
          }
        />

        <View style={{ marginBottom: spacing.md }}>
          <SegmentedControl
            value={section}
            onChange={setSection}
            options={[
              { value: "farms", label: "Farms" },
              { value: "crops", label: "Crops" },
              { value: "activities", label: "Logs" },
              { value: "inventory", label: "Stock" },
            ]}
          />
        </View>

        {section === "farms" ? (
          farmsQuery.isLoading ? (
            <LoadingView label="Loading farms..." />
          ) : farms.length === 0 ? (
            <EmptyState
              title="No farms yet"
              message="Create your first farm to start managing crops, inputs, and workers."
              actionLabel="Add farm"
              onAction={() => setModal("farms")}
            />
          ) : (
            farms.map((farm) => (
              <Pressable key={farm.id} onPress={() => router.push(`/farms/${farm.id}`)} style={{ marginBottom: spacing.sm }}>
                <Card style={styles.itemCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemTitle, { color: colors.text }]}>{farm.name}</Text>
                    <View style={styles.metaRow}>
                      <MapPin size={13} color={colors.textMuted} />
                      <Text style={{ fontSize: 12, color: colors.textMuted }}>{farm.location || "No location"}</Text>
                    </View>
                    <View style={styles.tagRow}>
                      <Badge label={`${farm.land_area_acres} ac`} bg={colors.primarySoft} fg={colors.primary} />
                      <Badge label={`${farm.crop_count} crops`} bg={colors.infoSoft} fg={colors.info} />
                      <Badge label={`${farm.member_count} workers`} bg={colors.bgSubtle} fg={colors.textSecondary} />
                    </View>
                  </View>
                  <ChevronRight size={18} color={colors.textLight} />
                </Card>
              </Pressable>
            ))
          )
        ) : section === "crops" ? (
          cropsQuery.isLoading ? (
            <LoadingView label="Loading crops..." />
          ) : crops.length === 0 ? (
            <EmptyState title="No crops yet" message="Record your first crop to track growth stages." actionLabel="Add crop" onAction={openAdd} />
          ) : (
            crops.map((crop) => {
              const tone = orderStatusTone(crop.status, colors);
              return (
                <Pressable key={crop.id} onPress={() => router.push(`/crops/${crop.id}`)} style={{ marginBottom: spacing.sm }}>
                  <Card style={styles.itemCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: colors.text }]}>{crop.name}</Text>
                      <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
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
          )
        ) : section === "activities" ? (
          <>
            <View style={{ marginBottom: spacing.md }}>
              <ChipRow value={actFilter} onChange={setActFilter} options={ACTIVITY_TYPES} />
            </View>
            {activitiesQuery.isLoading ? (
              <LoadingView label="Loading activities..." />
            ) : activities.length === 0 ? (
              <EmptyState
                title="No activity logs"
                message="Log fertilization, pest control, irrigation, or harvest records."
                actionLabel="Log activity"
                onAction={openAdd}
              />
            ) : (
              activities.map((act) => (
                <Card key={act.id} style={{ marginBottom: spacing.sm, gap: 6 }}>
                  <View style={styles.between}>
                    <Text style={[styles.itemTitle, { color: colors.text, flex: 1 }]}>{act.title}</Text>
                    <Badge label={act.activity_type_label} bg={colors.primarySoft} fg={colors.primary} />
                  </View>
                  <Text style={{ fontSize: 12, color: colors.textMuted }}>
                    {act.farm_name}
                    {act.crop_name ? ` • ${act.crop_name}` : ""} • {formatDate(act.performed_on)}
                  </Text>
                  <View style={styles.tagRow}>
                    {act.quantity ? (
                      <Badge label={`${act.quantity} ${act.unit}`} bg={colors.bgSubtle} fg={colors.textSecondary} />
                    ) : null}
                    {act.cost ? (
                      <Badge label={formatINR(act.cost)} bg={colors.warningSoft} fg={colors.warning} />
                    ) : null}
                  </View>
                </Card>
              ))
            )}
          </>
        ) : (
          <>
            <View style={{ marginBottom: spacing.md }}>
              <ChipRow value={invFilter} onChange={setInvFilter} options={INVENTORY_CATEGORIES} />
            </View>
            {inventoryQuery.isLoading ? (
              <LoadingView label="Loading inventory..." />
            ) : inventory.length === 0 ? (
              <EmptyState
                title="No inventory items"
                message="Track seeds, fertilizers, pesticides, tools, and stock levels."
                actionLabel="Add stock item"
                onAction={openAdd}
              />
            ) : (
              inventory.map((item) => {
                const expTone = orderStatusTone(item.expiry_status, colors);
                return (
                  <Card key={item.id} style={{ marginBottom: spacing.sm, gap: 6 }}>
                    <View style={styles.between}>
                      <Text style={[styles.itemTitle, { color: colors.text, flex: 1 }]}>{item.name}</Text>
                      <Text style={{ fontSize: 15, fontWeight: "800", color: colors.primary }}>
                        {item.quantity} {item.unit}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 12, color: colors.textMuted }}>
                      {item.farm_name} • {item.category_label}
                      {item.purchase_price ? ` • Value ${formatINR(item.total_value)}` : ""}
                    </Text>
                    <View style={styles.tagRow}>
                      {item.is_low_stock ? (
                        <View style={[styles.alertChip, { backgroundColor: colors.dangerSoft }]}>
                          <AlertTriangle size={12} color={colors.danger} />
                          <Text style={{ fontSize: 11, fontWeight: "700", color: colors.danger }}>Low stock</Text>
                        </View>
                      ) : null}
                      {item.expiry_date ? (
                        <Badge label={`Exp: ${formatDate(item.expiry_date)}`} bg={expTone.bg} fg={expTone.fg} />
                      ) : null}
                    </View>
                  </Card>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      {/* Unified Creation Modal */}
      <Modal visible={modal !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: colors.bg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {modal === "farms"
                  ? "Add Farm"
                  : modal === "crops"
                    ? "Add Crop"
                    : modal === "activities"
                      ? "Log Activity"
                      : "Add Inventory Item"}
              </Text>
              <Pressable onPress={() => setModal(null)}><X size={20} color={colors.text} /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <ErrorBanner message={formError} />

              {modal !== "farms" && farms.length > 0 ? (
                <View style={{ marginBottom: spacing.md }}>
                  <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Farm</Text>
                  <ChipRow
                    value={ensureFarm()}
                    onChange={setPickedFarmId}
                    options={farms.map((f) => ({ value: f.id, label: f.name }))}
                  />
                </View>
              ) : null}

              {modal === "farms" ? (
                <>
                  <TextField label="Farm name" value={farmName} onChangeText={setFarmName} placeholder="Green Valley Farm" />
                  <TextField label="Location" value={farmLocation} onChangeText={setFarmLocation} placeholder="District, State" />
                  <TextField label="Land area (acres)" value={farmArea} onChangeText={setFarmArea} keyboardType="decimal-pad" placeholder="5.5" />
                  <TextField label="Soil type" value={soilType} onChangeText={setSoilType} placeholder="Loamy" />
                  <TextField label="Water source" value={waterSource} onChangeText={setWaterSource} placeholder="Borewell / Canal" />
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
                </>
              ) : modal === "crops" ? (
                <>
                  <TextField label="Crop name" value={cropName} onChangeText={setCropName} placeholder="Tomatoes" />
                  <TextField label="Variety" value={cropVariety} onChangeText={setCropVariety} placeholder="Hybrid" />
                  <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Category</Text>
                  <View style={{ marginBottom: spacing.md }}>
                    <ChipRow value={cropCategory} onChange={setCropCategory} options={CROP_CATEGORIES} />
                  </View>
                  <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Growth stage</Text>
                  <View style={{ marginBottom: spacing.md }}>
                    <ChipRow value={cropStage} onChange={setCropStage} options={GROWTH_STAGES} />
                  </View>
                  <TextField label="Area (acres)" value={cropArea} onChangeText={setCropArea} keyboardType="decimal-pad" placeholder="1.5" />
                  <Button
                    label="Add crop"
                    loading={cropMutation.isPending}
                    disabled={!ensureFarm() || !cropName.trim() || !cropArea.trim()}
                    onPress={() =>
                      cropMutation.mutate({
                        farm: ensureFarm(),
                        name: cropName.trim(),
                        variety: cropVariety.trim(),
                        category: cropCategory,
                        growth_stage: cropStage,
                        area_acres: cropArea.trim(),
                      })
                    }
                  />
                </>
              ) : modal === "activities" ? (
                <>
                  <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Activity type</Text>
                  <View style={{ marginBottom: spacing.md }}>
                    <ChipRow
                      value={actType}
                      onChange={setActType}
                      options={ACTIVITY_TYPES.filter((a) => a.value !== "")}
                    />
                  </View>
                  <TextField label="Title" value={actTitle} onChangeText={setActTitle} placeholder="Applied NPK fertilizer" />
                  <TextField label="Date (YYYY-MM-DD)" value={actDate} onChangeText={setActDate} />
                  <TextField label="Quantity (optional)" value={actQty} onChangeText={setActQty} keyboardType="decimal-pad" placeholder="25" />
                  <TextField label="Unit (optional)" value={actUnit} onChangeText={setActUnit} placeholder="kg / litre / hrs" />
                  <TextField label="Cost ₹ (optional)" value={actCost} onChangeText={setActCost} keyboardType="decimal-pad" placeholder="1200" />
                  <Button
                    label="Save activity log"
                    loading={actMutation.isPending}
                    disabled={!ensureFarm() || !actTitle.trim()}
                    onPress={() =>
                      actMutation.mutate({
                        farm: ensureFarm(),
                        activity_type: actType,
                        title: actTitle.trim(),
                        performed_on: actDate.trim() || todayISO(),
                        quantity: actQty.trim() || null,
                        unit: actUnit.trim(),
                        cost: actCost.trim() || null,
                      })
                    }
                  />
                </>
              ) : (
                <>
                  <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Category</Text>
                  <View style={{ marginBottom: spacing.md }}>
                    <ChipRow
                      value={invCategory}
                      onChange={setInvCategory}
                      options={INVENTORY_CATEGORIES.filter((c) => c.value !== "")}
                    />
                  </View>
                  <TextField label="Item name" value={invName} onChangeText={setInvName} placeholder="Urea / Neem Oil" />
                  <TextField label="Quantity" value={invQty} onChangeText={setInvQty} keyboardType="decimal-pad" placeholder="50" />
                  <TextField label="Unit" value={invUnit} onChangeText={setInvUnit} placeholder="kg / litre" />
                  <TextField label="Low stock alert level" value={invReorder} onChangeText={setInvReorder} keyboardType="decimal-pad" placeholder="10" />
                  <TextField label="Unit price ₹ (optional)" value={invPrice} onChangeText={setInvPrice} keyboardType="decimal-pad" placeholder="320" />
                  <Button
                    label="Add inventory item"
                    loading={invMutation.isPending}
                    disabled={!ensureFarm() || !invName.trim() || !invQty.trim()}
                    onPress={() =>
                      invMutation.mutate({
                        farm: ensureFarm(),
                        category: invCategory,
                        name: invName.trim(),
                        quantity: invQty.trim(),
                        unit: invUnit.trim() || "kg",
                        reorder_level: invReorder.trim() || "0",
                        purchase_price: invPrice.trim() || null,
                      })
                    }
                  />
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.lg, paddingBottom: 32 },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.full,
  },
  addBtnText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  itemCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  itemTitle: { fontSize: 15, fontWeight: "700" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3 },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  alertChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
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
  modalTitle: { fontSize: 20, fontWeight: "800" },
});
