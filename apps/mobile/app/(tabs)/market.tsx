import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Heart, MapPin, Plus, Search, ShoppingCart, X } from "lucide-react-native";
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
import { useCart } from "../../src/cart-context";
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
import { radius, spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";

export default function MarketTab() {
  const qc = useQueryClient();
  const { colors } = useTheme();
  const { addItem, count: cartCount } = useCart();
  const [tab, setTab] = useState<"discover" | "mine" | "saved">("discover");
  const [search, setSearch] = useState("");
  const [locationQuery, setLocationQuery] = useState("");
  const [category, setCategory] = useState("");
  const [organicOnly, setOrganicOnly] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [formError, setFormError] = useState("");

  // Create listing form
  const [title, setTitle] = useState("");
  const [lCat, setLCat] = useState("vegetable");
  const [price, setPrice] = useState("");
  const [unit, setUnit] = useState("kg");
  const [qty, setQty] = useState("");
  const [minQty, setMinQty] = useState("1");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [isOrganic, setIsOrganic] = useState(false);

  const discoverQuery = useQuery({
    queryKey: ["listings", "discover", search, locationQuery, category, organicOnly],
    queryFn: () =>
      listListings({
        search: search.trim(),
        location: locationQuery.trim(),
        category,
        organic: organicOnly,
      }),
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
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["listings"] }),
  });

  const createMutation = useMutation({
    mutationFn: createListing,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["listings"] });
      setCreateOpen(false);
      setTitle("");
      setPrice("");
      setQty("");
      setLocation("");
      setDescription("");
      setFormError("");
      setTab("mine");
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : "Could not publish listing."),
  });

  const activeQuery = tab === "discover" ? discoverQuery : tab === "mine" ? mineQuery : savedQuery;
  const listings = activeQuery.data ?? [];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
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
          subtitle="Location-based fresh produce trading."
          right={
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <Pressable
                onPress={() => router.push("/cart")}
                style={[styles.cartBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <ShoppingCart size={18} color={colors.text} />
                {cartCount > 0 ? (
                  <View style={[styles.cartBadge, { backgroundColor: colors.primary }]}>
                    <Text style={styles.cartBadgeText}>{cartCount}</Text>
                  </View>
                ) : null}
              </Pressable>
              <Pressable
                style={[styles.addBtn, { backgroundColor: colors.primary }]}
                onPress={() => {
                  setFormError("");
                  setCreateOpen(true);
                }}
              >
                <Plus size={16} color="#fff" />
                <Text style={styles.addBtnText}>Sell</Text>
              </Pressable>
            </View>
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
            <View style={[styles.searchWrap, { backgroundColor: colors.card, borderColor: colors.borderStrong }]}>
              <Search size={16} color={colors.textLight} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search produce..."
                placeholderTextColor={colors.textLight}
                style={[styles.searchInput, { color: colors.text }]}
              />
            </View>
            <View style={[styles.searchWrap, { backgroundColor: colors.card, borderColor: colors.borderStrong }]}>
              <MapPin size={16} color={colors.textLight} />
              <TextInput
                value={locationQuery}
                onChangeText={setLocationQuery}
                placeholder="Filter by village, district, state..."
                placeholderTextColor={colors.textLight}
                style={[styles.searchInput, { color: colors.text }]}
              />
            </View>
            <ChipRow value={category} onChange={setCategory} options={LISTING_CATEGORIES} />
            <View style={styles.organicRow}>
              <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textSecondary }}>Organic only</Text>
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
            title={tab === "mine" ? "No listings posted" : tab === "saved" ? "No saved listings" : "No matching produce"}
            message={
              tab === "mine"
                ? "Publish your harvest so buyers can order."
                : tab === "saved"
                  ? "Tap the heart icon on any listing to save it."
                  : "Try clearing search or location filters."
            }
            actionLabel={tab === "mine" ? "Create listing" : undefined}
            onAction={tab === "mine" ? () => setCreateOpen(true) : undefined}
          />
        ) : (
          listings.map((item) => {
            const tone = orderStatusTone(item.availability_status, colors);
            return (
              <Pressable key={item.id} onPress={() => router.push(`/market/${item.id}`)} style={{ marginBottom: spacing.sm }}>
                <Card style={{ gap: 8 }}>
                  <View style={styles.listingTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.listingTitle, { color: colors.text }]}>{item.title}</Text>
                      <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
                        by {item.seller_name}
                      </Text>
                    </View>
                    {!item.is_owner ? (
                      <Pressable hitSlop={10} onPress={() => saveMutation.mutate(item.id)}>
                        <Heart
                          size={19}
                          color={item.is_saved ? colors.danger : colors.textMuted}
                          fill={item.is_saved ? colors.danger : "transparent"}
                        />
                      </Pressable>
                    ) : null}
                  </View>

                  <View style={styles.priceRow}>
                    <Text style={[styles.price, { color: colors.primary }]}>
                      {formatINR(item.price_per_unit)}
                      <Text style={{ fontSize: 13, fontWeight: "500", color: colors.textMuted }}> / {item.unit}</Text>
                    </Text>
                    <Text style={{ fontSize: 12, color: colors.textSecondary, fontWeight: "600" }}>
                      {item.quantity_available} {item.unit} left
                    </Text>
                  </View>

                  <View style={styles.metaRow}>
                    <MapPin size={13} color={colors.textMuted} />
                    <Text style={{ fontSize: 12, color: colors.textMuted }}>
                      {[item.location_name, item.district, item.state].filter(Boolean).join(", ") || "Location not specified"}
                    </Text>
                  </View>

                  <View style={styles.bottomRow}>
                    <View style={styles.tagRow}>
                      <Badge label={item.availability_status_label} bg={tone.bg} fg={tone.fg} />
                      {item.is_organic ? <Badge label="Organic" bg={colors.successSoft} fg={colors.success} /> : null}
                    </View>
                    {!item.is_owner && item.availability_status !== "sold_out" ? (
                      <Button
                        label="Add to Cart"
                        variant="secondary"
                        compact
                        onPress={() => addItem(item)}
                      />
                    ) : null}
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
          <View style={[styles.modalSheet, { backgroundColor: colors.bg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>New Listing</Text>
              <Pressable onPress={() => setCreateOpen(false)}><X size={20} color={colors.text} /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <ErrorBanner message={formError} />
              <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Fresh Organic Tomatoes" />
              <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Category</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow
                  value={lCat}
                  onChange={setLCat}
                  options={LISTING_CATEGORIES.filter((c) => c.value !== "")}
                />
              </View>
              <TextField label="Price per unit (₹)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="40" />
              <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Unit</Text>
              <View style={{ marginBottom: spacing.md }}>
                <ChipRow value={unit} onChange={setUnit} options={LISTING_UNITS.map((u) => ({ value: u, label: u }))} />
              </View>
              <TextField label="Quantity available" value={qty} onChangeText={setQty} keyboardType="decimal-pad" placeholder="100" />
              <TextField label="Minimum order quantity" value={minQty} onChangeText={setMinQty} keyboardType="decimal-pad" placeholder="5" />
              <TextField label="Pickup location" value={location} onChangeText={setLocation} placeholder="Village / Mandi / City" />
              <TextField label="Description" value={description} onChangeText={setDescription} multiline placeholder="Freshness, grade, packing..." />
              <View style={styles.organicRowModal}>
                <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textSecondary }}>Organic produce</Text>
                <Switch value={isOrganic} onValueChange={setIsOrganic} trackColor={{ true: colors.primary, false: colors.borderStrong }} />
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
  scroll: { padding: spacing.lg, paddingBottom: 32 },
  cartBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  cartBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  cartBadgeText: { color: "#fff", fontSize: 10, fontWeight: "700" },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: radius.full,
  },
  addBtnText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  filters: { gap: spacing.sm, marginBottom: spacing.md },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: 14 },
  organicRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 },
  organicRowModal: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.lg },
  listingTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  listingTitle: { fontSize: 16, fontWeight: "700" },
  priceRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  price: { fontSize: 19, fontWeight: "800" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  bottomRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 2 },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, flex: 1 },
  pickerLabel: { fontSize: 12, fontWeight: "600", marginBottom: 6 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  modalSheet: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.xl, maxHeight: "90%" },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.lg },
  modalTitle: { fontSize: 20, fontWeight: "800" },
});
