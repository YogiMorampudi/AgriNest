import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Pencil,
  Plus,
  Trash2,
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
  createStockTransaction,
  deleteInventoryItem,
  getInventoryItem,
  listCrops,
  listStockTransactions,
  updateInventoryItem,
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
import {
  INVENTORY_CATEGORIES,
  INVENTORY_UNITS,
  STOCK_TX_TYPES,
  formatDate,
  formatINR,
  humanize,
  orderStatusTone,
  todayISO,
} from "../../src/format";
import { radius, spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";

export default function InventoryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Stock transaction form state
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txType, setTxType] = useState<"purchase" | "usage" | "return" | "waste">("usage");
  const [txQty, setTxQty] = useState("");
  const [txCropId, setTxCropId] = useState("");
  const [txPrice, setTxPrice] = useState("");
  const [txSupplier, setTxSupplier] = useState("");
  const [txDate, setTxDate] = useState(todayISO());
  const [txNotes, setTxNotes] = useState("");
  const [txError, setTxError] = useState("");

  // Edit item modal state
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState("fertilizer");
  const [editSku, setEditSku] = useState("");
  const [editUnit, setEditUnit] = useState("kg");
  const [editReorder, setEditReorder] = useState("0");
  const [editPrice, setEditPrice] = useState("");
  const [editSupplier, setEditSupplier] = useState("");
  const [editExpiry, setEditExpiry] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editError, setEditError] = useState("");

  const itemQuery = useQuery({
    queryKey: ["inventory-item", id],
    queryFn: () => getInventoryItem(id!),
    enabled: Boolean(id),
  });

  const txQuery = useQuery({
    queryKey: ["inventory-transactions", id],
    queryFn: () => listStockTransactions(id!),
    enabled: Boolean(id),
  });

  const farmId = itemQuery.data?.farm;
  const cropsQuery = useQuery({
    queryKey: ["crops", "farm", farmId],
    queryFn: () => listCrops(farmId!),
    enabled: Boolean(farmId),
  });

  const txMutation = useMutation({
    mutationFn: () =>
      createStockTransaction(id!, {
        transaction_type: txType,
        quantity: txQty.trim(),
        crop: txCropId || null,
        unit_price: txPrice.trim() || null,
        supplier: txSupplier.trim(),
        performed_on: txDate.trim() || todayISO(),
        notes: txNotes.trim(),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["inventory-item", id] });
      void qc.invalidateQueries({ queryKey: ["inventory-transactions", id] });
      void qc.invalidateQueries({ queryKey: ["inventory"] });
      void qc.invalidateQueries({ queryKey: ["inventory-report"] });
      void qc.invalidateQueries({ queryKey: ["activities"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      setTxModalOpen(false);
      setTxQty("");
      setTxNotes("");
      setTxError("");
      setSuccess("Stock movement recorded and ledger updated.");
      setError("");
    },
    onError: (err) => setTxError(err instanceof Error ? err.message : "Could not record movement."),
  });

  const editMutation = useMutation({
    mutationFn: () =>
      updateInventoryItem(id!, {
        name: editName.trim(),
        category: editCategory,
        sku: editSku.trim(),
        unit: editUnit.trim() || "kg",
        reorder_level: editReorder.trim() || "0",
        purchase_price: editPrice.trim() || null,
        supplier: editSupplier.trim(),
        expiry_date: editExpiry.trim() || null,
        storage_location: editLocation.trim(),
        notes: editNotes.trim(),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["inventory-item", id] });
      void qc.invalidateQueries({ queryKey: ["inventory"] });
      void qc.invalidateQueries({ queryKey: ["inventory-report"] });
      setEditModalOpen(false);
      setEditError("");
      setSuccess("Inventory item updated.");
      setError("");
    },
    onError: (err) => setEditError(err instanceof Error ? err.message : "Could not update item."),
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteInventoryItem(id!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["inventory"] });
      void qc.invalidateQueries({ queryKey: ["inventory-report"] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      void qc.invalidateQueries({ queryKey: ["activities"] });
      router.back();
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not delete item."),
  });

  if (itemQuery.isLoading) return <LoadingView label="Loading inventory item..." />;
  if (itemQuery.isError || !itemQuery.data) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg, flex: 1 }]}>
        <ErrorBanner
          message={
            itemQuery.error instanceof Error ? itemQuery.error.message : "Inventory item not found."
          }
        />
      </View>
    );
  }

  const item = itemQuery.data;
  const transactions = txQuery.data ?? [];
  const farmCrops = cropsQuery.data ?? [];
  const expTone = orderStatusTone(item.expiry_status, colors);

  function openEditModal() {
    setEditName(item.name);
    setEditCategory(item.category);
    setEditSku(item.sku);
    setEditUnit(item.unit);
    setEditReorder(item.reorder_level);
    setEditPrice(item.purchase_price ?? "");
    setEditSupplier(item.supplier);
    setEditExpiry(item.expiry_date ?? "");
    setEditLocation(item.storage_location);
    setEditNotes(item.notes);
    setEditError("");
    setEditModalOpen(true);
  }

  function openTxModal(defaultType: "purchase" | "usage" | "return" | "waste") {
    setTxType(defaultType);
    setTxQty("");
    setTxCropId("");
    setTxPrice(defaultType === "purchase" ? (item.purchase_price ?? "") : "");
    setTxSupplier(defaultType === "purchase" ? item.supplier : "");
    setTxDate(todayISO());
    setTxNotes("");
    setTxError("");
    setTxModalOpen(true);
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.container, { backgroundColor: colors.bg }]}
      refreshControl={
        <RefreshControl
          refreshing={itemQuery.isRefetching || txQuery.isRefetching}
          onRefresh={() => {
            void itemQuery.refetch();
            void txQuery.refetch();
          }}
          tintColor={colors.primary}
        />
      }
    >
      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <Card style={{ marginBottom: spacing.lg }}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 21, fontWeight: "800", color: colors.text }}>{item.name}</Text>
            <Text style={{ fontSize: 13, color: colors.textMuted, marginTop: 2 }}>
              {item.farm_name}
              {item.storage_location ? ` • ${item.storage_location}` : ""}
            </Text>
          </View>
          {item.can_manage ? (
            <Pressable
              onPress={openEditModal}
              style={[styles.iconPill, { backgroundColor: colors.primarySoft }]}
              accessibilityLabel="Edit inventory item"
            >
              <Pencil size={16} color={colors.primary} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.badges}>
          <Badge label={item.category_label} bg={colors.primarySoft} fg={colors.primary} />
          {item.is_low_stock ? (
            <View style={[styles.alertChip, { backgroundColor: colors.dangerSoft }]}>
              <AlertTriangle size={12} color={colors.danger} />
              <Text style={{ fontSize: 11, fontWeight: "700", color: colors.danger }}>Low stock</Text>
            </View>
          ) : null}
          {item.expiry_date ? (
            <Badge
              label={`${humanize(item.expiry_status)}: ${formatDate(item.expiry_date)}`}
              bg={expTone.bg}
              fg={expTone.fg}
            />
          ) : null}
        </View>

        <View style={[styles.grid, { borderTopColor: colors.border }]}>
          <InfoBox label="Current Stock" value={`${item.quantity} ${item.unit}`} highlight />
          <InfoBox label="Reorder Level" value={`${item.reorder_level} ${item.unit}`} />
          <InfoBox
            label="Unit Price"
            value={item.purchase_price ? formatINR(item.purchase_price) : "—"}
          />
          <InfoBox label="Stock Value" value={formatINR(item.total_value)} />
          <InfoBox label="Supplier" value={item.supplier || "—"} />
          <InfoBox label="SKU / Batch" value={item.sku || "—"} />
        </View>

        {item.notes ? (
          <View style={[styles.notesBox, { borderTopColor: colors.border }]}>
            <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textMuted, textTransform: "uppercase" }}>
              Notes
            </Text>
            <Text style={{ fontSize: 13, color: colors.textSecondary, marginTop: 4, lineHeight: 19 }}>
              {item.notes}
            </Text>
          </View>
        ) : null}
      </Card>

      {item.can_manage ? (
        <Card style={{ marginBottom: spacing.lg, gap: 10 }}>
          <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>
            Adjust Stock & Record Movement
          </Text>
          <Text style={{ fontSize: 12, color: colors.textMuted }}>
            Recording fertilizer, pesticide, herbicide, or seed usage automatically logs a farm operation entry.
          </Text>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Button
              label="+ Stock In"
              compact
              onPress={() => openTxModal("purchase")}
              style={{ flex: 1 }}
            />
            <Button
              label="− Record Usage"
              variant="secondary"
              compact
              onPress={() => openTxModal("usage")}
              style={{ flex: 1 }}
            />
          </View>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Button
              label="Return (+)"
              variant="ghost"
              compact
              onPress={() => openTxModal("return")}
              style={{ flex: 1 }}
            />
            <Button
              label="Waste / Expired (−)"
              variant="ghost"
              compact
              onPress={() => openTxModal("waste")}
              style={{ flex: 1 }}
            />
          </View>
        </Card>
      ) : null}

      <View style={styles.rowBetween}>
        <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text, marginBottom: spacing.sm }}>
          Stock Ledger ({transactions.length})
        </Text>
      </View>

      {txQuery.isLoading ? (
        <LoadingView label="Loading transactions..." />
      ) : transactions.length === 0 ? (
        <Card style={{ marginBottom: spacing.lg }}>
          <Text style={{ fontSize: 13, color: colors.textMuted }}>
            No stock transactions recorded yet.
          </Text>
        </Card>
      ) : (
        <View style={{ marginBottom: spacing.lg }}>
          {transactions.map((tx) => {
            const isIn = tx.transaction_type === "purchase" || tx.transaction_type === "return";
            const tone = orderStatusTone(tx.transaction_type, colors);
            return (
              <Card key={tx.id} style={{ marginBottom: spacing.sm, gap: 6 }}>
                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                    {isIn ? (
                      <ArrowDownLeft size={15} color={colors.success} />
                    ) : (
                      <ArrowUpRight size={15} color={colors.warning} />
                    )}
                    <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text, flex: 1 }}>
                      {tx.transaction_type_label}
                    </Text>
                  </View>
                  <Badge
                    label={`${isIn ? "+" : "−"}${tx.quantity} ${tx.unit}`}
                    bg={tone.bg}
                    fg={tone.fg}
                  />
                </View>
                <Text style={{ fontSize: 12, color: colors.textMuted }}>
                  {formatDate(tx.performed_on)}
                  {tx.crop_name ? ` • Crop: ${tx.crop_name}` : ""}
                  {tx.unit_price !== null ? ` • ${formatINR(tx.unit_price)}/${tx.unit}` : ""}
                  {tx.supplier ? ` • ${tx.supplier}` : ""}
                </Text>
                {tx.notes ? (
                  <Text style={{ fontSize: 12, color: colors.textSecondary }}>{tx.notes}</Text>
                ) : null}
                <Text style={{ fontSize: 11, color: colors.textLight }}>
                  Recorded by {tx.recorded_by_name}
                </Text>
              </Card>
            );
          })}
        </View>
      )}

      {item.can_delete ? (
        <Button
          label="Delete inventory item"
          variant="danger"
          loading={deleteMutation.isPending}
          onPress={() =>
            Alert.alert(
              "Delete item?",
              `Remove ${item.name} and its stock transaction history?`,
              [
                { text: "Cancel", style: "cancel" },
                { text: "Delete", style: "destructive", onPress: () => deleteMutation.mutate() },
              ],
            )
          }
        />
      ) : null}

      {/* Stock Transaction Modal */}
      <Modal visible={txModalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: colors.bg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Record Stock Movement</Text>
              <Pressable onPress={() => setTxModalOpen(false)}>
                <X size={20} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <ErrorBanner message={txError} />
              <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Transaction Type</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow
                  value={txType}
                  onChange={setTxType}
                  options={STOCK_TX_TYPES.map((t) => ({ value: t.value, label: t.label }))}
                />
              </View>
              <TextField
                label={`Quantity (${item.unit}) — Available: ${item.quantity}`}
                value={txQty}
                onChangeText={setTxQty}
                keyboardType="decimal-pad"
                placeholder="5"
              />
              <TextField
                label="Date (YYYY-MM-DD)"
                value={txDate}
                onChangeText={setTxDate}
                placeholder={todayISO()}
              />
              {farmCrops.length > 0 ? (
                <View style={{ marginBottom: spacing.md }}>
                  <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>
                    Crop (optional usage link)
                  </Text>
                  <ChipRow
                    value={txCropId}
                    onChange={setTxCropId}
                    options={[
                      { value: "", label: "General / Farm-wide" },
                      ...farmCrops.map((c) => ({ value: c.id, label: c.name })),
                    ]}
                  />
                </View>
              ) : null}
              {txType === "purchase" ? (
                <>
                  <TextField
                    label="Unit price ₹ (optional)"
                    value={txPrice}
                    onChangeText={setTxPrice}
                    keyboardType="decimal-pad"
                    placeholder="320"
                  />
                  <TextField
                    label="Supplier (optional)"
                    value={txSupplier}
                    onChangeText={setTxSupplier}
                    placeholder="AgroCorp"
                  />
                </>
              ) : null}
              <TextField
                label="Notes (optional)"
                value={txNotes}
                onChangeText={setTxNotes}
                multiline
                placeholder="Applied to block A, invoice #..."
              />
              <Button
                label="Save Stock Movement"
                loading={txMutation.isPending}
                disabled={!txQty.trim() || Number(txQty) <= 0}
                onPress={() => txMutation.mutate()}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Edit Item Modal */}
      <Modal visible={editModalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: colors.bg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Edit Inventory Item</Text>
              <Pressable onPress={() => setEditModalOpen(false)}>
                <X size={20} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <ErrorBanner message={editError} />
              <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Category</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow
                  value={editCategory}
                  onChange={setEditCategory}
                  options={INVENTORY_CATEGORIES.filter((c) => c.value !== "")}
                />
              </View>
              <TextField label="Item name" value={editName} onChangeText={setEditName} />
              <TextField label="SKU / Batch (optional)" value={editSku} onChangeText={setEditSku} />
              <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Unit</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow
                  value={editUnit}
                  onChange={setEditUnit}
                  options={INVENTORY_UNITS.map((u) => ({ value: u, label: u }))}
                />
              </View>
              <TextField label="Unit (or custom)" value={editUnit} onChangeText={setEditUnit} />
              <TextField
                label="Reorder alert level"
                value={editReorder}
                onChangeText={setEditReorder}
                keyboardType="decimal-pad"
              />
              <TextField
                label="Unit purchase price ₹ (optional)"
                value={editPrice}
                onChangeText={setEditPrice}
                keyboardType="decimal-pad"
              />
              <TextField label="Supplier (optional)" value={editSupplier} onChangeText={setEditSupplier} />
              <TextField
                label="Expiry date (YYYY-MM-DD, optional)"
                value={editExpiry}
                onChangeText={setEditExpiry}
                placeholder="2027-06-30"
              />
              <TextField
                label="Storage location (optional)"
                value={editLocation}
                onChangeText={setEditLocation}
              />
              <TextField label="Notes (optional)" value={editNotes} onChangeText={setEditNotes} multiline />
              <Button
                label="Save Changes"
                loading={editMutation.isPending}
                disabled={!editName.trim()}
                onPress={() => editMutation.mutate()}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function InfoBox({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ width: "48%", marginBottom: spacing.md }}>
      <Text style={{ fontSize: 11, fontWeight: "600", color: colors.textMuted, textTransform: "uppercase" }}>
        {label}
      </Text>
      <Text
        style={{
          fontSize: 14,
          fontWeight: "800",
          color: highlight ? colors.primary : colors.text,
          marginTop: 2,
        }}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, paddingBottom: 40, flexGrow: 1 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  iconPill: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: spacing.md },
  alertChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingTop: spacing.md,
    borderTopWidth: 1,
  },
  notesBox: {
    marginTop: spacing.xs,
    paddingTop: spacing.md,
    borderTopWidth: 1,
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
