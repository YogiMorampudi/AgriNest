import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Heart, MapPin, Plus, Search, X } from "lucide-react-native";
import { useState } from "react";
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  createListing,
  listListings,
  listMyListings,
  listSavedListings,
  toggleSaveListing,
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
import { LISTING_CATEGORIES, LISTING_UNITS, formatINR, orderStatusTone } from "../../src/format";
import { colors, radius, spacing } from "../../src/theme";

export default function MarketTab() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<"discover" | "mine" | "saved">("discover");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [organicOnly, setOrganicOnly] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [formError, setFormError] = useState("");

  // Create listing form
  const [title, setTitle] = useState("");
  const [lCat, setLCat] = useState("vegetables");
  const [price, setPrice] = useState("");
  const [unit, setUnit] = useState("kg");
  const [qty, setQty] = useState("");
  const [minQty, setMinQty] = useState("1");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [isOrganic, setIsOrganic] = useState(false);

  const discoverQuery = useQuery({
    queryKey: ["listings", "discover", search, category, organicOnly],
    queryFn: () => listListings({ search: search.trim(), category, organic: organicOnly }),
    enabled: tab === "discover",
  });
  const mineQuery = useQuery({
    queryKey: ["listings", "mine"],
    queryFn: listMyListings,
    enabled: tab === "mine",
  });
  const savedQuery = useQuery({
    queryKey: ["listings", "saved"],
    queryFn: listSavedListings,
    enabled: tab === "saved",
  });

  const saveMutation = useMutation({
    mutationFn: toggleSaveListing,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["listings"] });
    },
  });

  const createMutation = useMutation({
    mutationFn: createListing,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["listings"] });
      setCreateOpen(false);
      setTitle("");
      setPrice("");
      setQty("");
      setMinQty("1");
      setLocation("");
      setDescription("");
      setIsOrganic(false);
      setFormError("");
      setTab("mine");
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : "Could not publish listing."),
  });

  const activeQuery = tab === "discover" ? discoverQuery : tab === "mine" ? mineQuery : savedQuery;
  const listings = activeQuery.data ?? [];

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={activeQuery.isRefetching}
            onRefresh={() => void activeQuery.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        <ScreenHeader
          eyebrow="PRODUCE MARKET"
          title="Marketplace"
          subtitle="Buy fresh produce or sell your harvest."
          right={
            <Pressable style={styles.addBtn} onPress={() => { setFormError(""); setCreateOpen(true); }}>
              <Plus size={18} color={colors.white} />
              <Text style={styles.addBtnText}>Sell</Text>
            </Pressable>
          }
        />

        <View style={{ marginBottom: spacing.md }}>
          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              { value: "discover", label: "Discover" },
              { value: "mine", label: "My Listings" },
              { value: "saved", label: "Saved" },
            ]}
          />
        </View>

        {tab === "discover" ? (
          <View style={styles.filters}>
            <View style={styles.searchWrap}>
              <Search size={16} color={colors.textLight} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search produce or location..."
                placeholderTextColor={colors.textLight}
                style={styles.searchInput}
              />
            </View>
            <ChipRow value={category} onChange={setCategory} options={LISTING_CATEGORIES} />
            <View style={styles.organicRow}>
              <Text style={styles.organicLabel}>Organic only</Text>
              <Switch
                value={organicOnly}
                onValueChange={setOrganicOnly}
                trackColor={{ true: colors.primary, false: colors.borderStrong }}
              />
            </View>
          </View>
        ) : null}

        {activeQuery.isLoading ? (
          <LoadingView label="Loading listings..." />
        ) : listings.length === 0 ? (
          <EmptyState
            title={
              tab === "mine"
                ? "No listings posted"
                : tab === "saved"
                  ? "No saved listings"
                  : "No matching produce"
            }
            message={
              tab === "mine"
                ? "List your harvested produce so buyers can place orders."
                : tab === "saved"
                  ? "Tap the heart icon on any listing to save it here."
                  : "Try clearing filters or check back later."
            }
            actionLabel={tab === "mine" ? "Create listing" : undefined}
            onAction={tab === "mine" ? () => setCreateOpen(true) : undefined}
          />
        ) : (
          listings.map((item) => {
            const tone = orderStatusTone(item.availability_status);
            return (
              <Pressable
                key={item.id}
                onPress={() => router.push(`/market/${item.id}`)}
                style={{ marginBottom: spacing.sm }}
              >
                <Card style={styles.listingCard}>
                  <View style={styles.listingTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.listingTitle}>{item.title}</Text>
                      <Text style={styles.listingSeller}>by {item.seller_name}</Text>
                    </View>
                    {!item.is_owner ? (
                      <Pressable
                        hitSlop={10}
                        onPress={() => saveMutation.mutate(item.id)}
                        style={styles.heartBtn}
                      >
                        <Heart
                          size={18}
                          color={item.is_saved ? colors.danger : colors.textMuted}
                          fill={item.is_saved ? colors.danger : "transparent"}
                        />
                      </Pressable>
                    ) : null}
                  </View>

                  <View style={styles.priceRow}>
                    <Text style={styles.price}>
                      {formatINR(item.price_per_unit)}
                      <Text style={styles.priceUnit}> / {item.unit}</Text>
                    </Text>
                    <Text style={styles.qty}>
                      {item.quantity_available} {item.unit} left
                    </Text>
                  </View>

                  <View style={styles.metaRow}>
                    <MapPin size={13} color={colors.textMuted} />
                    <Text style={styles.metaText}>
                      {[item.location_name, item.district, item.state].filter(Boolean).join(", ") || "Location not specified"}
                    </Text>
                  </View>

                  <View style={styles.tagRow}>
                    <Badge label={item.availability_status_label} bg={tone.bg} fg={tone.fg} />
                    {item.is_organic ? <Badge label="Organic" bg={colors.successSoft} fg={colors.success} /> : null}
                    <Badge label={item.category_label} bg={colors.bgSubtle} fg={colors.textSecondary} />
                  </View>
                </Card>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {/* Create Listing Modal */}
      <Modal visible={createOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>New Listing</Text>
              <Pressable onPress={() => setCreateOpen(false)}><X size={20} color={colors.text} /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <ErrorBanner message={formError} />
              <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Fresh Organic Tomatoes" />
              <Text style={styles.pickerLabel}>Category</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow
                  value={lCat}
                  onChange={setLCat}
                  options={LISTING_CATEGORIES.filter((c) => c.value !== "")}
                />
              </View>
              <TextField label="Price per unit (₹)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="40" />
              <Text style={styles.pickerLabel}>Unit</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow
                  value={unit}
                  onChange={setUnit}
                  options={LISTING_UNITS.map((u) => ({ value: u, label: u }))}
                />
              </View>
              <TextField label="Quantity available" value={qty} onChangeText={setQty} keyboardType="decimal-pad" placeholder="100" />
              <TextField label="Minimum order quantity" value={minQty} onChangeText={setMinQty} keyboardType="decimal-pad" placeholder="5" />
              <TextField label="Pickup location" value={location} onChangeText={setLocation} placeholder="Village / Mandi / City" />
              <TextField label="Description" value={description} onChangeText={setDescription} multiline placeholder="Harvest freshness, packing details..." />
              <View style={styles.organicRowModal}>
                <Text style={styles.organicLabel}>Certified / Natural Organic</Text>
                <Switch
                  value={isOrganic}
                  onValueChange={setIsOrganic}
                  trackColor={{ true: colors.primary, false: colors.borderStrong }}
                />
              </View>
              <Button
                label="Publish listing"
                loading={createMutation.isPending}
                disabled={!title.trim() || !price.trim() || !qty.trim()}
                onPress={() =>
                  createMutation.mutate({
                    title: title.trim(),
                    category: lCat,
                    price_per_unit: price.trim(),
                    unit,
                    quantity_available: qty.trim(),
                    min_order_quantity: minQty.trim() || "1",
                    location_name: location.trim(),
                    description: description.trim(),
                    is_organic: isOrganic,
                  })
                }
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
  filters: { gap: spacing.sm, marginBottom: spacing.md },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 14 },
  organicRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  organicRowModal: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.lg,
  },
  organicLabel: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  listingCard: { gap: 8 },
  listingTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  listingTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  listingSeller: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  heartBtn: { padding: 4 },
  priceRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  price: { fontSize: 19, fontWeight: "800", color: colors.primary },
  priceUnit: { fontSize: 13, fontWeight: "500", color: colors.textMuted },
  qty: { fontSize: 12, color: colors.textSecondary, fontWeight: "600" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 12, color: colors.textMuted },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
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
    maxHeight: "90%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.lg,
  },
  modalTitle: { fontSize: 20, fontWeight: "800", color: colors.text },
});
