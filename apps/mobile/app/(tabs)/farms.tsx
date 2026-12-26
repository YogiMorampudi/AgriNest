import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  AlertTriangle,
  ChevronRight,
  Droplets,
  FlaskConical,
  MapPin,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sprout,
  Store,
  Trash2,
  UserPlus,
  Users,
  Wheat,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  addFarmMember,
  createActivity,
  createCrop,
  createFarm,
  createInventoryItem,
  deleteActivity,
  getInventoryReport,
  listActivities,
  listCrops,
  listFarmMembers,
  listFarms,
  listInventory,
  removeFarmMember,
  updateActivity,
  updateCrop,
  updateFarmMemberRole,
} from "../../src/api";
import { useAuth } from "../../src/auth-context";
import { PrivateApiImage } from "../../src/components/listing-photo";
import { SinglePhotoPicker } from "../../src/components/media-picker";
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
  SuccessBanner,
  TextField,
} from "../../src/components/ui";
import {
  ACTIVITY_TYPES,
  CROP_CATEGORIES,
  CROP_STATUSES,
  FARM_ROLES,
  GROWTH_STAGES,
  INVENTORY_CATEGORIES,
  INVENTORY_UNITS,
  formatDate,
  formatINR,
  humanize,
  orderStatusTone,
  todayISO,
} from "../../src/format";
import { radius, spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";
import type { FarmActivity, FarmMember, SelectedUploadFile } from "../../src/types";

type Section = "farms" | "crops" | "activities" | "inventory";
type OpsFocus = "standard" | "fertilizers" | "pesticides" | "irrigation" | "harvest" | "workers";
type ModalMode = "farms" | "crops" | "activities" | "inventory" | null;

const FOCUS_MODULES: { value: OpsFocus; label: string }[] = [
  { value: "standard", label: "Standard View" },
  { value: "fertilizers", label: "Fertilizers" },
  { value: "pesticides", label: "Pesticides" },
  { value: "irrigation", label: "Irrigation" },
  { value: "harvest", label: "Harvest" },
  { value: "workers", label: "Workers" },
];

export default function OperationsTab() {
  const qc = useQueryClient();
  const { profile } = useAuth();
  const { colors } = useTheme();

  const [section, setSection] = useState<Section>("farms");
  const [focus, setFocus] = useState<OpsFocus>("standard");
  const [searchText, setSearchText] = useState("");
  const [farmFilter, setFarmFilter] = useState("");
  const [cropStatusFilter, setCropStatusFilter] = useState("");
  const [actFilter, setActFilter] = useState("");
  const [invFilter, setInvFilter] = useState("");
  const [invAlertFilter, setInvAlertFilter] = useState<"" | "low_stock" | "soon" | "expired">("");

  const [modal, setModal] = useState<ModalMode>(null);
  const [editingActivity, setEditingActivity] = useState<FarmActivity | null>(null);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  // Shared farm picker
  const [pickedFarmId, setPickedFarmId] = useState<string>("");

  // Farm create state
  const [farmName, setFarmName] = useState("");
  const [farmLocation, setFarmLocation] = useState("");
  const [farmArea, setFarmArea] = useState("");
  const [soilType, setSoilType] = useState("");
  const [waterSource, setWaterSource] = useState("");
  const [irrigationType, setIrrigationType] = useState("");
  const [farmCover, setFarmCover] = useState<SelectedUploadFile | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);

  // Crop create state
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
  const [cropPhoto, setCropPhoto] = useState<SelectedUploadFile | null>(null);

  // Activity create / edit state
  const [actType, setActType] = useState("fertilization");
  const [actCropId, setActCropId] = useState("");
  const [actTitle, setActTitle] = useState("");
  const [actDate, setActDate] = useState(todayISO());
  const [actQty, setActQty] = useState("");
  const [actUnit, setActUnit] = useState("kg");
  const [actCost, setActCost] = useState("");
  const [actNotes, setActNotes] = useState("");
  const [actAttachment, setActAttachment] = useState<SelectedUploadFile | null>(null);

  // Inventory create state
  const [invName, setInvName] = useState("");
  const [invCategory, setInvCategory] = useState("fertilizer");
  const [invSku, setInvSku] = useState("");
  const [invQty, setInvQty] = useState("");
  const [invUnit, setInvUnit] = useState("kg");
  const [invReorder, setInvReorder] = useState("5");
  const [invPrice, setInvPrice] = useState("");
  const [invSupplier, setInvSupplier] = useState("");
  const [invExpiry, setInvExpiry] = useState("");
  const [invStorage, setInvStorage] = useState("");
  const [invNotes, setInvNotes] = useState("");

  // Workers state
  const [workerFarmId, setWorkerFarmId] = useState("");
  const [workerEmail, setWorkerEmail] = useState("");
  const [workerRole, setWorkerRole] = useState("farm_worker");
  const [editingMember, setEditingMember] = useState<FarmMember | null>(null);
  const [memberRoleDraft, setMemberRoleDraft] = useState("farm_worker");

  const canCreateFarm = ["super_admin", "farm_admin", "farmer"].includes(profile?.role ?? "");

  const farmsQuery = useQuery({
    queryKey: ["farms", searchText],
    queryFn: () => listFarms({ search: focus === "standard" && section === "farms" ? searchText.trim() : undefined }),
  });

  const cropsQuery = useQuery({
    queryKey: ["crops", farmFilter, cropStatusFilter, searchText],
    queryFn: () =>
      listCrops({
        farm: farmFilter || undefined,
        status: cropStatusFilter || undefined,
        search: focus === "standard" && section === "crops" ? searchText.trim() || undefined : undefined,
      }),
  });

  const effectiveActType =
    focus === "fertilizers"
      ? "fertilization"
      : focus === "pesticides"
        ? "pest_control"
        : focus === "irrigation"
          ? "irrigation"
          : focus === "harvest"
            ? "harvest"
            : actFilter;

  const activitiesQuery = useQuery({
    queryKey: ["activities", effectiveActType, farmFilter, searchText, focus, section],
    queryFn: () =>
      listActivities({
        activity_type: effectiveActType || undefined,
        farm: farmFilter || undefined,
        search: focus === "standard" && section === "activities" ? searchText.trim() || undefined : undefined,
      }),
    enabled:
      section === "activities" ||
      ["fertilizers", "pesticides", "irrigation", "harvest"].includes(focus),
  });

  const effectiveInvCategory =
    focus === "fertilizers"
      ? "fertilizer"
      : focus === "pesticides"
        ? ""
        : invFilter;

  const inventoryQuery = useQuery({
    queryKey: ["inventory", effectiveInvCategory, farmFilter, invAlertFilter, searchText, focus, section],
    queryFn: () =>
      listInventory({
        category: effectiveInvCategory || undefined,
        farm: farmFilter || undefined,
        low_stock: invAlertFilter === "low_stock" ? true : undefined,
        expiry: invAlertFilter === "soon" || invAlertFilter === "expired" ? invAlertFilter : undefined,
        search: focus === "standard" && section === "inventory" ? searchText.trim() || undefined : undefined,
      }),
    enabled: section === "inventory" || ["fertilizers", "pesticides"].includes(focus),
  });

  const invReportQuery = useQuery({
    queryKey: ["inventory-report", farmFilter],
    queryFn: () => getInventoryReport(farmFilter || undefined),
    enabled: section === "inventory" || focus === "fertilizers" || focus === "pesticides",
  });

  const farms = useMemo(() => farmsQuery.data ?? [], [farmsQuery.data]);
  const manageableFarms = useMemo(() => farms.filter((f) => f.can_manage), [farms]);
  const crops = useMemo(() => cropsQuery.data ?? [], [cropsQuery.data]);
  const activities = useMemo(() => activitiesQuery.data ?? [], [activitiesQuery.data]);
  const inventory = useMemo(() => {
    const raw = inventoryQuery.data ?? [];
    if (focus === "pesticides") {
      return raw.filter((i) => i.category === "pesticide" || i.category === "herbicide");
    }
    return raw;
  }, [focus, inventoryQuery.data]);

  const activeWorkerFarmId = workerFarmId || farms[0]?.id || "";
  const activeWorkerFarm = farms.find((f) => f.id === activeWorkerFarmId);
  const membersQuery = useQuery({
    queryKey: ["farm-members", activeWorkerFarmId],
    queryFn: () => listFarmMembers(activeWorkerFarmId),
    enabled: focus === "workers" && Boolean(activeWorkerFarmId),
  });
  const members = membersQuery.data ?? [];

  const ensureFarm = () => pickedFarmId || manageableFarms[0]?.id || farms[0]?.id || "";
  const cropsForPickedFarm = useMemo(
    () => crops.filter((c) => !ensureFarm() || c.farm === ensureFarm()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [crops, pickedFarmId, farms],
  );

  const farmMutation = useMutation({
    mutationFn: () =>
      createFarm(
        {
          name: farmName.trim(),
          location: farmLocation.trim(),
          land_area_acres: farmArea.trim(),
          soil_type: soilType.trim(),
          water_source: waterSource.trim(),
          irrigation_type: irrigationType.trim(),
        },
        farmCover,
        farmCover ? (p) => setUploadPct(p) : undefined,
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["farms"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      setModal(null);
      setFarmName("");
      setFarmLocation("");
      setFarmArea("");
      setSoilType("");
      setWaterSource("");
      setIrrigationType("");
      setFarmCover(null);
      setUploadPct(null);
      setNotice("Farm created.");
    },
    onError: (e) => {
      setUploadPct(null);
      setFormError(e instanceof Error ? e.message : "Could not create farm.");
    },
  });

  const cropMutation = useMutation({
    mutationFn: () =>
      createCrop(
        {
          farm: ensureFarm(),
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
        },
        cropPhoto,
        cropPhoto ? (p) => setUploadPct(p) : undefined,
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["crops"] });
      void qc.invalidateQueries({ queryKey: ["farms"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      void qc.invalidateQueries({ queryKey: ["activities"] });
      setModal(null);
      setCropName("");
      setCropVariety("");
      setCropArea("");
      setCropPlants("");
      setCropPlantedOn("");
      setCropHarvestOn("");
      setCropNotes("");
      setCropPhoto(null);
      setUploadPct(null);
      setNotice("Crop added.");
    },
    onError: (e) => {
      setUploadPct(null);
      setFormError(e instanceof Error ? e.message : "Could not create crop.");
    },
  });

  const actMutation = useMutation({
    mutationFn: () => {
      const payload = {
        farm: ensureFarm(),
        crop: actCropId || null,
        activity_type: actType,
        title: actTitle.trim(),
        description: actNotes.trim(),
        performed_on: actDate.trim() || todayISO(),
        quantity: actQty.trim() || null,
        unit: actUnit.trim(),
        cost: actCost.trim() || null,
      };
      if (editingActivity) {
        return updateActivity(
          editingActivity.id,
          payload,
          actAttachment,
          actAttachment ? (p) => setUploadPct(p) : undefined,
        );
      }
      return createActivity(
        payload,
        actAttachment,
        actAttachment ? (p) => setUploadPct(p) : undefined,
      );
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["activities"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      setModal(null);
      setEditingActivity(null);
      setActTitle("");
      setActQty("");
      setActCost("");
      setActNotes("");
      setActAttachment(null);
      setUploadPct(null);
      setNotice(editingActivity ? "Activity updated." : "Activity logged.");
    },
    onError: (e) => {
      setUploadPct(null);
      setFormError(e instanceof Error ? e.message : "Could not save activity.");
    },
  });

  const deleteActMutation = useMutation({
    mutationFn: deleteActivity,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["activities"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      setNotice("Activity removed.");
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : "Could not delete activity."),
  });

  const invMutation = useMutation({
    mutationFn: () =>
      createInventoryItem({
        farm: ensureFarm(),
        category: invCategory,
        name: invName.trim(),
        sku: invSku.trim(),
        quantity: invQty.trim(),
        unit: invUnit.trim() || "kg",
        reorder_level: invReorder.trim() || "0",
        purchase_price: invPrice.trim() || null,
        supplier: invSupplier.trim(),
        expiry_date: invExpiry.trim() || null,
        storage_location: invStorage.trim(),
        notes: invNotes.trim(),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["inventory"] });
      void qc.invalidateQueries({ queryKey: ["inventory-report"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      void qc.invalidateQueries({ queryKey: ["activities"] });
      setModal(null);
      setInvName("");
      setInvSku("");
      setInvQty("");
      setInvPrice("");
      setInvSupplier("");
      setInvExpiry("");
      setInvStorage("");
      setInvNotes("");
      setNotice("Inventory item added.");
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : "Could not add inventory item."),
  });

  const markHarvestedMutation = useMutation({
    mutationFn: (cropId: string) =>
      updateCrop(cropId, { status: "harvested", growth_stage: "harvested" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["crops"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      void qc.invalidateQueries({ queryKey: ["activities"] });
      setNotice("Crop marked as Harvested.");
    },
  });

  const addMemberMutation = useMutation({
    mutationFn: () =>
      addFarmMember(activeWorkerFarmId, {
        email: workerEmail.trim().toLowerCase(),
        role: workerRole,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["farm-members", activeWorkerFarmId] });
      void qc.invalidateQueries({ queryKey: ["farms"] });
      setWorkerEmail("");
      setNotice("Team member added.");
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : "Could not add member."),
  });

  const updateMemberRoleMutation = useMutation({
    mutationFn: ({ membershipId, role }: { membershipId: number; role: string }) =>
      updateFarmMemberRole(activeWorkerFarmId, membershipId, role),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["farm-members", activeWorkerFarmId] });
      setEditingMember(null);
      setNotice("Member role updated.");
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : "Could not update role."),
  });

  const removeMemberMutation = useMutation({
    mutationFn: (membershipId: number) => removeFarmMember(activeWorkerFarmId, membershipId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["farm-members", activeWorkerFarmId] });
      void qc.invalidateQueries({ queryKey: ["farms"] });
      setNotice("Member removed.");
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : "Could not remove member."),
  });

  function openAdd(forcedMode?: ModalMode, presetType?: string) {
    setFormError("");
    setUploadPct(null);
    setEditingActivity(null);
    const targetMode = forcedMode ?? section;
    if (targetMode !== "farms" && farms.length === 0) {
      setModal("farms");
      return;
    }
    if (!pickedFarmId && (manageableFarms[0] || farms[0])) {
      setPickedFarmId((manageableFarms[0] ?? farms[0]).id);
    }
    if (targetMode === "activities" && presetType) {
      setActType(presetType);
    } else if (targetMode === "activities") {
      setActType(
        focus === "fertilizers"
          ? "fertilization"
          : focus === "pesticides"
            ? "pest_control"
            : focus === "irrigation"
              ? "irrigation"
              : focus === "harvest"
                ? "harvest"
                : "fertilization",
      );
    }
    if (targetMode === "inventory" && presetType) {
      setInvCategory(presetType);
    } else if (targetMode === "inventory") {
      setInvCategory(focus === "pesticides" ? "pesticide" : "fertilizer");
    }
    setModal(targetMode);
  }

  function openEditActivity(act: FarmActivity) {
    setEditingActivity(act);
    setPickedFarmId(act.farm);
    setActCropId(act.crop ?? "");
    setActType(act.activity_type);
    setActTitle(act.title);
    setActDate(act.performed_on);
    setActQty(act.quantity ?? "");
    setActUnit(act.unit);
    setActCost(act.cost ?? "");
    setActNotes(act.description);
    setActAttachment(null);
    setUploadPct(null);
    setFormError("");
    setModal("activities");
  }

  const refreshing =
    farmsQuery.isRefetching ||
    cropsQuery.isRefetching ||
    activitiesQuery.isRefetching ||
    inventoryQuery.isRefetching;

  const canAddInCurrentView =
    focus !== "workers" &&
    ((section === "farms" && canCreateFarm) ||
      (section === "crops" && manageableFarms.length > 0) ||
      section === "activities" ||
      (section === "inventory" && manageableFarms.length > 0));

  const harvestReadyCrops = useMemo(
    () =>
      crops.filter(
        (c) =>
          c.status !== "harvested" &&
          (c.expected_harvest_on || c.growth_stage === "maturity" || c.growth_stage === "fruiting"),
      ),
    [crops],
  );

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
              void activitiesQuery.refetch();
              void inventoryQuery.refetch();
              void invReportQuery.refetch();
            }}
            tintColor={colors.primary}
          />
        }
      >
        <ScreenHeader
          eyebrow="FARM OPERATIONS"
          title="Operations"
          subtitle="Farms, crops, inputs, irrigation, workers & harvest."
          right={
            canAddInCurrentView ? (
              <Pressable
                style={[styles.addBtn, { backgroundColor: colors.primary }]}
                onPress={() => openAdd()}
              >
                <Plus size={18} color="#fff" />
                <Text style={styles.addBtnText}>Add</Text>
              </Pressable>
            ) : null
          }
        />

        <SuccessBanner message={notice} />
        {modal === null ? <ErrorBanner message={formError} /> : null}

        {/* Module Focus Shortcuts */}
        <View style={{ marginBottom: spacing.sm }}>
          <ChipRow value={focus} onChange={setFocus} options={FOCUS_MODULES} />
        </View>

        {focus === "standard" ? (
          <>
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

            <View
              style={[
                styles.searchWrap,
                { backgroundColor: colors.card, borderColor: colors.borderStrong, marginBottom: spacing.sm },
              ]}
            >
              <Search size={16} color={colors.textLight} />
              <TextInput
                value={searchText}
                onChangeText={setSearchText}
                placeholder={`Search ${section}...`}
                placeholderTextColor={colors.textLight}
                style={[styles.searchInput, { color: colors.text }]}
              />
              {searchText ? (
                <Pressable onPress={() => setSearchText("")}>
                  <X size={15} color={colors.textMuted} />
                </Pressable>
              ) : null}
            </View>

            {section !== "farms" && farms.length > 1 ? (
              <View style={{ marginBottom: spacing.sm }}>
                <ChipRow
                  value={farmFilter}
                  onChange={setFarmFilter}
                  options={[
                    { value: "", label: "All Farms" },
                    ...farms.map((f) => ({ value: f.id, label: f.name })),
                  ]}
                />
              </View>
            ) : null}
          </>
        ) : null}

        {/* Specialized Operations Views */}
        {focus === "fertilizers" || focus === "pesticides" ? (
          <View style={{ gap: spacing.md }}>
            <Card style={{ gap: 8 }}>
              <View style={styles.between}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  {focus === "fertilizers" ? (
                    <FlaskConical size={18} color={colors.primary} />
                  ) : (
                    <ShieldCheck size={18} color={colors.primary} />
                  )}
                  <Text style={[styles.itemTitle, { color: colors.text }]}>
                    {focus === "fertilizers" ? "Fertilizers Stock & Applications" : "Pesticides & Crop Protection"}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                {manageableFarms.length > 0 ? (
                  <Button
                    label={focus === "fertilizers" ? "+ Add Fertilizer" : "+ Add Pesticide"}
                    compact
                    onPress={() => openAdd("inventory", focus === "fertilizers" ? "fertilizer" : "pesticide")}
                    style={{ flex: 1 }}
                  />
                ) : null}
                <Button
                  label={focus === "fertilizers" ? "Log Application" : "Log Treatment"}
                  variant="secondary"
                  compact
                  onPress={() =>
                    openAdd("activities", focus === "fertilizers" ? "fertilization" : "pest_control")
                  }
                  style={{ flex: 1 }}
                />
              </View>
            </Card>

            <Text style={[styles.subHeading, { color: colors.text }]}>
              Inventory Stock ({inventory.length})
            </Text>
            {inventory.length === 0 ? (
              <Card>
                <Text style={{ fontSize: 13, color: colors.textMuted }}>
                  No {focus} in stock yet.
                </Text>
              </Card>
            ) : (
              inventory.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => router.push(`/inventory/${item.id}`)}
                  style={{ marginBottom: spacing.xs }}
                >
                  <Card style={styles.itemCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: colors.text }]}>{item.name}</Text>
                      <Text style={{ fontSize: 12, color: colors.textMuted }}>
                        {item.farm_name} • {item.quantity} {item.unit}
                        {item.is_low_stock ? " • Low stock!" : ""}
                      </Text>
                    </View>
                    <Badge label="Adjust / Ledger" bg={colors.primarySoft} fg={colors.primary} />
                    <ChevronRight size={16} color={colors.textLight} />
                  </Card>
                </Pressable>
              ))
            )}

            <Text style={[styles.subHeading, { color: colors.text }]}>
              Application Logs ({activities.length})
            </Text>
            {activities.length === 0 ? (
              <Card>
                <Text style={{ fontSize: 13, color: colors.textMuted }}>
                  No {focus === "fertilizers" ? "fertilization" : "pest control"} logs yet.
                </Text>
              </Card>
            ) : (
              activities.map((act) => (
                <ActivityCard
                  key={act.id}
                  act={act}
                  onEdit={() => openEditActivity(act)}
                  onDelete={() =>
                    Alert.alert("Delete log?", `Remove "${act.title}"?`, [
                      { text: "Cancel", style: "cancel" },
                      { text: "Delete", style: "destructive", onPress: () => deleteActMutation.mutate(act.id) },
                    ])
                  }
                />
              ))
            )}
          </View>
        ) : focus === "irrigation" ? (
          <View style={{ gap: spacing.md }}>
            <Card style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Droplets size={18} color={colors.info} />
                <Text style={[styles.itemTitle, { color: colors.text }]}>
                  Irrigation Systems &amp; Watering Logs
                </Text>
              </View>
              <Button
                label="+ Log Irrigation Cycle"
                compact
                onPress={() => openAdd("activities", "irrigation")}
              />
            </Card>

            <Text style={[styles.subHeading, { color: colors.text }]}>
              Farm Water &amp; Irrigation Setup
            </Text>
            {farms.map((farm) => (
              <Pressable key={farm.id} onPress={() => router.push(`/farms/${farm.id}`)}>
                <Card style={styles.itemCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemTitle, { color: colors.text }]}>{farm.name}</Text>
                    <Text style={{ fontSize: 12, color: colors.textMuted }}>
                      Water: {farm.water_source || "Not set"} • Method: {farm.irrigation_type || "Not set"}
                    </Text>
                  </View>
                  <ChevronRight size={16} color={colors.textLight} />
                </Card>
              </Pressable>
            ))}

            <Text style={[styles.subHeading, { color: colors.text }]}>
              Irrigation Activity History ({activities.length})
            </Text>
            {activities.length === 0 ? (
              <Card>
                <Text style={{ fontSize: 13, color: colors.textMuted }}>
                  No irrigation cycles logged yet.
                </Text>
              </Card>
            ) : (
              activities.map((act) => (
                <ActivityCard
                  key={act.id}
                  act={act}
                  onEdit={() => openEditActivity(act)}
                  onDelete={() =>
                    Alert.alert("Delete log?", `Remove "${act.title}"?`, [
                      { text: "Cancel", style: "cancel" },
                      { text: "Delete", style: "destructive", onPress: () => deleteActMutation.mutate(act.id) },
                    ])
                  }
                />
              ))
            )}
          </View>
        ) : focus === "harvest" ? (
          <View style={{ gap: spacing.md }}>
            <Card style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Wheat size={18} color={colors.warning} />
                <Text style={[styles.itemTitle, { color: colors.text }]}>
                  Harvest Schedule &amp; Yield Records
                </Text>
              </View>
              <Button
                label="+ Log Harvest Yield"
                compact
                onPress={() => openAdd("activities", "harvest")}
              />
            </Card>

            <Text style={[styles.subHeading, { color: colors.text }]}>
              Upcoming &amp; Ready Crops ({harvestReadyCrops.length})
            </Text>
            {harvestReadyCrops.length === 0 ? (
              <Card>
                <Text style={{ fontSize: 13, color: colors.textMuted }}>
                  No upcoming harvest schedules set on active crops.
                </Text>
              </Card>
            ) : (
              harvestReadyCrops.map((crop) => (
                <Card key={crop.id} style={{ gap: 8 }}>
                  <View style={styles.between}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: colors.text }]}>{crop.name}</Text>
                      <Text style={{ fontSize: 12, color: colors.textMuted }}>
                        {crop.farm_name} • {crop.area_acres} ac • {crop.growth_stage_label}
                        {crop.expected_harvest_on ? ` • Due ${formatDate(crop.expected_harvest_on)}` : ""}
                      </Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: "row", gap: spacing.sm }}>
                    {crop.can_manage ? (
                      <Button
                        label="Mark Harvested"
                        compact
                        loading={markHarvestedMutation.isPending}
                        onPress={() => markHarvestedMutation.mutate(crop.id)}
                        style={{ flex: 1 }}
                      />
                    ) : null}
                    <Button
                      label="Sell Harvest"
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
              ))
            )}

            <Text style={[styles.subHeading, { color: colors.text }]}>
              Harvest Logs ({activities.length})
            </Text>
            {activities.length === 0 ? (
              <Card>
                <Text style={{ fontSize: 13, color: colors.textMuted }}>
                  No harvest events recorded yet.
                </Text>
              </Card>
            ) : (
              activities.map((act) => (
                <ActivityCard
                  key={act.id}
                  act={act}
                  onEdit={() => openEditActivity(act)}
                  onDelete={() =>
                    Alert.alert("Delete log?", `Remove "${act.title}"?`, [
                      { text: "Cancel", style: "cancel" },
                      { text: "Delete", style: "destructive", onPress: () => deleteActMutation.mutate(act.id) },
                    ])
                  }
                />
              ))
            )}
          </View>
        ) : focus === "workers" ? (
          <View style={{ gap: spacing.md }}>
            {farms.length === 0 ? (
              <EmptyState
                title="No farms yet"
                message="Create a farm first to invite farm workers and managers."
              />
            ) : (
              <>
                <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Select Farm</Text>
                <ChipRow
                  value={activeWorkerFarmId}
                  onChange={setWorkerFarmId}
                  options={farms.map((f) => ({ value: f.id, label: f.name }))}
                />
                {membersQuery.isLoading ? (
                  <LoadingView label="Loading team members..." />
                ) : (
                  members.map((m) => (
                    <Card key={m.id} style={styles.itemCard}>
                      <Users size={16} color={colors.primary} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.itemTitle, { color: colors.text }]}>
                          {m.full_name} {m.is_owner ? "(Owner)" : ""}
                        </Text>
                        <Text style={{ fontSize: 12, color: colors.textMuted }}>{m.user_email}</Text>
                      </View>
                      <Badge label={humanize(m.role)} bg={colors.primarySoft} fg={colors.primary} />
                      {activeWorkerFarm?.can_manage && !m.is_owner ? (
                        <View style={{ flexDirection: "row", gap: 10 }}>
                          <Pressable
                            hitSlop={8}
                            onPress={() => {
                              setEditingMember(m);
                              setMemberRoleDraft(m.role);
                            }}
                          >
                            <Pencil size={15} color={colors.primary} />
                          </Pressable>
                          <Pressable
                            hitSlop={8}
                            onPress={() => removeMemberMutation.mutate(m.id)}
                          >
                            <Trash2 size={15} color={colors.danger} />
                          </Pressable>
                        </View>
                      ) : null}
                    </Card>
                  ))
                )}

                {activeWorkerFarm?.can_manage ? (
                  <Card style={{ gap: 8 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <UserPlus size={16} color={colors.primary} />
                      <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }}>
                        Invite Worker / Manager to {activeWorkerFarm.name}
                      </Text>
                    </View>
                    <TextField
                      label="Verified user email"
                      value={workerEmail}
                      onChangeText={setWorkerEmail}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      placeholder="worker@example.com"
                    />
                    <ChipRow value={workerRole} onChange={setWorkerRole} options={FARM_ROLES} />
                    <Button
                      label="Add Team Member"
                      compact
                      loading={addMemberMutation.isPending}
                      disabled={!workerEmail.trim()}
                      onPress={() => addMemberMutation.mutate()}
                    />
                  </Card>
                ) : null}
              </>
            )}
          </View>
        ) : section === "farms" ? (
          farmsQuery.isLoading ? (
            <LoadingView label="Loading farms..." />
          ) : farms.length === 0 ? (
            <EmptyState
              title="No farms yet"
              message={
                canCreateFarm
                  ? "Create your first farm to start managing crops, inputs, and workers."
                  : "A farm admin can add you to an existing farm."
              }
              actionLabel={canCreateFarm ? "Add farm" : undefined}
              onAction={canCreateFarm ? () => openAdd("farms") : undefined}
            />
          ) : (
            farms.map((farm) => (
              <Pressable key={farm.id} onPress={() => router.push(`/farms/${farm.id}`)} style={{ marginBottom: spacing.sm }}>
                <Card style={{ gap: 8 }}>
                  {farm.has_cover_image ? (
                    <PrivateApiImage
                      path={`/api/v1/farms/${farm.id}/cover-image/`}
                      hasPhoto={farm.has_cover_image}
                      height={120}
                      hidePlaceholder
                    />
                  ) : null}
                  <View style={styles.itemCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: colors.text }]}>{farm.name}</Text>
                      <View style={styles.metaRow}>
                        <MapPin size={13} color={colors.textMuted} />
                        <Text style={{ fontSize: 12, color: colors.textMuted }}>
                          {farm.location || "No location"}
                          {farm.irrigation_type ? ` • ${farm.irrigation_type}` : ""}
                        </Text>
                      </View>
                      <View style={styles.tagRow}>
                        <Badge label={`${farm.land_area_acres} ac`} bg={colors.primarySoft} fg={colors.primary} />
                        <Badge label={`${farm.crop_count} crops`} bg={colors.infoSoft} fg={colors.info} />
                        <Badge label={`${farm.member_count} workers`} bg={colors.bgSubtle} fg={colors.textSecondary} />
                      </View>
                    </View>
                    <ChevronRight size={18} color={colors.textLight} />
                  </View>
                </Card>
              </Pressable>
            ))
          )
        ) : section === "crops" ? (
          <>
            <View style={{ marginBottom: spacing.md }}>
              <ChipRow
                value={cropStatusFilter}
                onChange={setCropStatusFilter}
                options={[{ value: "", label: "All Statuses" }, ...CROP_STATUSES]}
              />
            </View>
            {cropsQuery.isLoading ? (
              <LoadingView label="Loading crops..." />
            ) : crops.length === 0 ? (
              <EmptyState
                title="No crops found"
                message="Record your first crop to track growth stages, plant counts, and harvest dates."
                actionLabel={manageableFarms.length > 0 ? "Add crop" : undefined}
                onAction={manageableFarms.length > 0 ? () => openAdd("crops") : undefined}
              />
            ) : (
              crops.map((crop) => {
                const tone = orderStatusTone(crop.status, colors);
                return (
                  <Pressable key={crop.id} onPress={() => router.push(`/crops/${crop.id}`)} style={{ marginBottom: spacing.sm }}>
                    <Card style={{ gap: 8 }}>
                      {crop.has_photo ? (
                        <PrivateApiImage
                          path={`/api/v1/crops/${crop.id}/photo/`}
                          hasPhoto={crop.has_photo}
                          height={110}
                          hidePlaceholder
                        />
                      ) : null}
                      <View style={styles.itemCard}>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.itemTitle, { color: colors.text }]}>{crop.name}</Text>
                          <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
                            {crop.farm_name} • {crop.area_acres} ac
                            {crop.plant_count !== null ? ` • ${crop.plant_count} plants` : ""}
                            {crop.expected_harvest_on ? ` • Harvest ${formatDate(crop.expected_harvest_on)}` : ""}
                          </Text>
                          <View style={styles.tagRow}>
                            <Badge
                              label={crop.growth_stage_label || humanize(crop.growth_stage)}
                              bg={colors.primarySoft}
                              fg={colors.primary}
                            />
                            <Badge label={humanize(crop.status)} bg={tone.bg} fg={tone.fg} />
                          </View>
                        </View>
                        <ChevronRight size={18} color={colors.textLight} />
                      </View>
                    </Card>
                  </Pressable>
                );
              })
            )}
          </>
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
                onAction={() => openAdd("activities")}
              />
            ) : (
              activities.map((act) => (
                <ActivityCard
                  key={act.id}
                  act={act}
                  onEdit={() => openEditActivity(act)}
                  onDelete={() =>
                    Alert.alert("Delete log?", `Remove "${act.title}"?`, [
                      { text: "Cancel", style: "cancel" },
                      { text: "Delete", style: "destructive", onPress: () => deleteActMutation.mutate(act.id) },
                    ])
                  }
                />
              ))
            )}
          </>
        ) : (
          <>
            {invReportQuery.data ? (
              <View style={styles.invKpiRow}>
                <Card style={styles.invKpiTile}>
                  <Text style={{ fontSize: 16, fontWeight: "800", color: colors.primary }}>
                    {invReportQuery.data.total_items}
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textMuted }}>Items</Text>
                </Card>
                <Card style={styles.invKpiTile}>
                  <Text style={{ fontSize: 16, fontWeight: "800", color: colors.primary }}>
                    {formatINR(invReportQuery.data.total_value)}
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textMuted }}>Value</Text>
                </Card>
                <Card style={styles.invKpiTile}>
                  <Text
                    style={{
                      fontSize: 16,
                      fontWeight: "800",
                      color: invReportQuery.data.low_stock_count > 0 ? colors.warning : colors.primary,
                    }}
                  >
                    {invReportQuery.data.low_stock_count}
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textMuted }}>Low Stock</Text>
                </Card>
                <Card style={styles.invKpiTile}>
                  <Text
                    style={{
                      fontSize: 16,
                      fontWeight: "800",
                      color:
                        invReportQuery.data.expired_count + invReportQuery.data.expiring_soon_count > 0
                          ? colors.danger
                          : colors.primary,
                    }}
                  >
                    {invReportQuery.data.expiring_soon_count}/{invReportQuery.data.expired_count}
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textMuted }}>Exp Soon/Exp</Text>
                </Card>
              </View>
            ) : null}

            <View style={{ marginBottom: spacing.sm }}>
              <ChipRow value={invFilter} onChange={setInvFilter} options={INVENTORY_CATEGORIES} />
            </View>
            <View style={{ marginBottom: spacing.md }}>
              <ChipRow
                value={invAlertFilter}
                onChange={setInvAlertFilter}
                options={[
                  { value: "", label: "All Stock States" },
                  { value: "low_stock", label: "Low Stock" },
                  { value: "soon", label: "Expiring (30d)" },
                  { value: "expired", label: "Expired" },
                ]}
              />
            </View>
            {inventoryQuery.isLoading ? (
              <LoadingView label="Loading inventory..." />
            ) : inventory.length === 0 ? (
              <EmptyState
                title="No inventory items"
                message="Track seeds, fertilizers, pesticides, tools, and stock movements."
                actionLabel={manageableFarms.length > 0 ? "Add stock item" : undefined}
                onAction={manageableFarms.length > 0 ? () => openAdd("inventory") : undefined}
              />
            ) : (
              inventory.map((item) => {
                const expTone = orderStatusTone(item.expiry_status, colors);
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => router.push(`/inventory/${item.id}`)}
                    style={{ marginBottom: spacing.sm }}
                  >
                    <Card style={{ gap: 6 }}>
                      <View style={styles.between}>
                        <Text style={[styles.itemTitle, { color: colors.text, flex: 1 }]}>{item.name}</Text>
                        <Text style={{ fontSize: 15, fontWeight: "800", color: colors.primary }}>
                          {item.quantity} {item.unit}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 12, color: colors.textMuted }}>
                        {item.farm_name} • {item.category_label}
                        {item.purchase_price ? ` • Value ${formatINR(item.total_value)}` : ""}
                        {` • ${item.transaction_count} tx`}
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
                        <Badge label="Open Ledger" bg={colors.bgSubtle} fg={colors.textSecondary} />
                      </View>
                    </Card>
                  </Pressable>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      {/* Edit Worker Role Modal */}
      <Modal visible={editingMember !== null} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: colors.bg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Role: {editingMember?.full_name}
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
              loading={updateMemberRoleMutation.isPending}
              onPress={() =>
                editingMember &&
                updateMemberRoleMutation.mutate({
                  membershipId: editingMember.id,
                  role: memberRoleDraft,
                })
              }
            />
          </View>
        </View>
      </Modal>

      {/* Unified Creation / Edit Modal */}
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
                      ? editingActivity
                        ? "Edit Activity"
                        : "Log Activity"
                      : "Add Inventory Item"}
              </Text>
              <Pressable onPress={() => setModal(null)}>
                <X size={20} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <ErrorBanner message={formError} />

              {modal !== "farms" && farms.length > 0 ? (
                <View style={{ marginBottom: spacing.md }}>
                  <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Farm</Text>
                  <ChipRow
                    value={ensureFarm()}
                    onChange={(next) => {
                      setPickedFarmId(next);
                      setActCropId("");
                    }}
                    options={(modal === "crops" ? manageableFarms : farms).map((f) => ({
                      value: f.id,
                      label: f.name,
                    }))}
                  />
                </View>
              ) : null}

              {modal === "farms" ? (
                <>
                  <SinglePhotoPicker
                    label="Farm cover photo (optional)"
                    file={farmCover}
                    onChange={setFarmCover}
                    onError={setFormError}
                    uploadProgress={uploadPct}
                  />
                  <TextField label="Farm name" value={farmName} onChangeText={setFarmName} placeholder="Green Valley Farm" />
                  <TextField label="Location" value={farmLocation} onChangeText={setFarmLocation} placeholder="District, State" />
                  <TextField label="Land area (acres)" value={farmArea} onChangeText={setFarmArea} keyboardType="decimal-pad" placeholder="5.5" />
                  <TextField label="Soil type" value={soilType} onChangeText={setSoilType} placeholder="Loamy" />
                  <TextField label="Water source" value={waterSource} onChangeText={setWaterSource} placeholder="Borewell / Canal" />
                  <TextField label="Irrigation type" value={irrigationType} onChangeText={setIrrigationType} placeholder="Drip / Sprinkler" />
                  <Button
                    label="Create farm"
                    loading={farmMutation.isPending}
                    disabled={!farmName.trim() || !farmLocation.trim() || !farmArea.trim()}
                    onPress={() => farmMutation.mutate()}
                  />
                </>
              ) : modal === "crops" ? (
                <>
                  <SinglePhotoPicker
                    label="Crop photo (optional)"
                    file={cropPhoto}
                    onChange={setCropPhoto}
                    onError={setFormError}
                    uploadProgress={uploadPct}
                  />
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
                  <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Growth stage</Text>
                  <View style={{ marginBottom: spacing.md }}>
                    <ChipRow value={cropStage} onChange={setCropStage} options={GROWTH_STAGES} />
                  </View>
                  <TextField label="Area (acres)" value={cropArea} onChangeText={setCropArea} keyboardType="decimal-pad" placeholder="1.5" />
                  <TextField label="Plant / tree count (optional)" value={cropPlants} onChangeText={setCropPlants} keyboardType="number-pad" placeholder="300" />
                  <TextField label="Planted date (YYYY-MM-DD, optional)" value={cropPlantedOn} onChangeText={setCropPlantedOn} placeholder={todayISO()} />
                  <TextField label="Expected harvest (YYYY-MM-DD, optional)" value={cropHarvestOn} onChangeText={setCropHarvestOn} placeholder="2027-03-15" />
                  <TextField label="Notes (optional)" value={cropNotes} onChangeText={setCropNotes} multiline />
                  <Button
                    label="Add crop"
                    loading={cropMutation.isPending}
                    disabled={!ensureFarm() || !cropName.trim() || !cropArea.trim()}
                    onPress={() => cropMutation.mutate()}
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
                  {cropsForPickedFarm.length > 0 ? (
                    <View style={{ marginBottom: spacing.md }}>
                      <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Crop (optional)</Text>
                      <ChipRow
                        value={actCropId}
                        onChange={setActCropId}
                        options={[
                          { value: "", label: "Whole Farm" },
                          ...cropsForPickedFarm.map((c) => ({ value: c.id, label: c.name })),
                        ]}
                      />
                    </View>
                  ) : null}
                  <TextField label="Title" value={actTitle} onChangeText={setActTitle} placeholder="Applied NPK fertilizer" />
                  <TextField label="Date (YYYY-MM-DD)" value={actDate} onChangeText={setActDate} />
                  <TextField label="Quantity (optional)" value={actQty} onChangeText={setActQty} keyboardType="decimal-pad" placeholder="25" />
                  <TextField label="Unit (optional)" value={actUnit} onChangeText={setActUnit} placeholder="kg / litre / hrs" />
                  <TextField label="Cost ₹ (optional)" value={actCost} onChangeText={setActCost} keyboardType="decimal-pad" placeholder="1200" />
                  <TextField label="Notes (optional)" value={actNotes} onChangeText={setActNotes} multiline />
                  <SinglePhotoPicker
                    label="Attachment photo (optional)"
                    file={actAttachment}
                    onChange={setActAttachment}
                    onError={setFormError}
                    uploadProgress={uploadPct}
                  />
                  <Button
                    label={editingActivity ? "Save changes" : "Save activity log"}
                    loading={actMutation.isPending}
                    disabled={!ensureFarm() || !actTitle.trim()}
                    onPress={() => actMutation.mutate()}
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
                  <TextField label="SKU / Batch (optional)" value={invSku} onChangeText={setInvSku} placeholder="BATCH-01" />
                  <TextField label="Quantity" value={invQty} onChangeText={setInvQty} keyboardType="decimal-pad" placeholder="50" />
                  <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Unit</Text>
                  <View style={{ marginBottom: spacing.md }}>
                    <ChipRow
                      value={invUnit}
                      onChange={setInvUnit}
                      options={INVENTORY_UNITS.map((u) => ({ value: u, label: u }))}
                    />
                  </View>
                  <TextField label="Unit (or custom)" value={invUnit} onChangeText={setInvUnit} placeholder="kg / litre" />
                  <TextField label="Low stock alert level" value={invReorder} onChangeText={setInvReorder} keyboardType="decimal-pad" placeholder="10" />
                  <TextField label="Unit price ₹ (optional)" value={invPrice} onChangeText={setInvPrice} keyboardType="decimal-pad" placeholder="320" />
                  <TextField label="Supplier (optional)" value={invSupplier} onChangeText={setInvSupplier} placeholder="AgroCorp" />
                  <TextField label="Expiry date (YYYY-MM-DD, optional)" value={invExpiry} onChangeText={setInvExpiry} placeholder="2027-06-30" />
                  <TextField label="Storage location (optional)" value={invStorage} onChangeText={setInvStorage} placeholder="Main Shed Rack A" />
                  <TextField label="Notes (optional)" value={invNotes} onChangeText={setInvNotes} multiline />
                  <Button
                    label="Add inventory item"
                    loading={invMutation.isPending}
                    disabled={!ensureFarm() || !invName.trim() || !invQty.trim()}
                    onPress={() => invMutation.mutate()}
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

function ActivityCard({
  act,
  onEdit,
  onDelete,
}: {
  act: FarmActivity;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Card style={{ marginBottom: spacing.sm, gap: 6 }}>
      <View style={styles.between}>
        <Text style={[styles.itemTitle, { color: colors.text, flex: 1 }]}>{act.title}</Text>
        <Badge label={act.activity_type_label} bg={colors.primarySoft} fg={colors.primary} />
      </View>
      <Text style={{ fontSize: 12, color: colors.textMuted }}>
        {act.farm_name}
        {act.crop_name ? ` • ${act.crop_name}` : ""} • {formatDate(act.performed_on)} • by {act.created_by_name}
      </Text>
      {act.description ? (
        <Text style={{ fontSize: 12, color: colors.textSecondary }}>{act.description}</Text>
      ) : null}
      {act.has_attachment ? (
        <PrivateApiImage
          path={`/api/v1/farms/activities/${act.id}/attachment/`}
          hasPhoto={act.has_attachment}
          height={110}
          hidePlaceholder
        />
      ) : null}
      <View style={styles.between}>
        <View style={styles.tagRow}>
          {act.quantity ? (
            <Badge label={`${act.quantity} ${act.unit}`} bg={colors.bgSubtle} fg={colors.textSecondary} />
          ) : null}
          {act.cost ? (
            <Badge label={formatINR(act.cost)} bg={colors.warningSoft} fg={colors.warning} />
          ) : null}
        </View>
        {act.can_edit || act.can_delete ? (
          <View style={{ flexDirection: "row", gap: 12 }}>
            {act.can_edit ? (
              <Pressable hitSlop={8} onPress={onEdit} accessibilityLabel={`Edit ${act.title}`}>
                <Pencil size={15} color={colors.primary} />
              </Pressable>
            ) : null}
            {act.can_delete ? (
              <Pressable hitSlop={8} onPress={onDelete} accessibilityLabel={`Delete ${act.title}`}>
                <Trash2 size={15} color={colors.danger} />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </Card>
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
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    minHeight: 42,
  },
  searchInput: { flex: 1, fontSize: 14 },
  subHeading: { fontSize: 14, fontWeight: "700", marginTop: 4 },
  invKpiRow: { flexDirection: "row", gap: spacing.xs, marginBottom: spacing.md },
  invKpiTile: { flex: 1, padding: spacing.sm, alignItems: "center" },
  itemCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  itemTitle: { fontSize: 15, fontWeight: "700" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3 },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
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
