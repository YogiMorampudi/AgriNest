import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import * as Linking from "expo-linking";
import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import {
  Camera,
  Heart,
  Image as ImageIcon,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  Navigation,
  Pencil,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Image,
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
  deleteListing,
  listCrops,
  listFarms,
  listListings,
  listMyListings,
  listSavedListings,
  toggleSaveListing,
  updateListing,
  type SelectedPhotoFile,
} from "../../src/api";
import { useCart } from "../../src/cart-context";
import { PrivateListingImage } from "../../src/components/listing-photo";
import { mapPickerAsset } from "../../src/components/media-picker";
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
  LISTING_AVAILABILITY,
  LISTING_CATEGORIES,
  LISTING_UNITS,
  formatINR,
  orderStatusTone,
} from "../../src/format";
import { radius, spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";
import type { ProduceListing } from "../../src/types";

const RADIUS_OPTIONS = [
  { value: "10", label: "10 km" },
  { value: "25", label: "25 km" },
  { value: "50", label: "50 km" },
  { value: "100", label: "100 km" },
  { value: "any", label: "Any distance" },
];

const SORT_OPTIONS = [
  { value: "-created_at", label: "Newest" },
  { value: "distance", label: "Nearest" },
  { value: "price_per_unit", label: "Price: Low→High" },
  { value: "-price_per_unit", label: "Price: High→Low" },
];

export default function MarketTab() {
  const qc = useQueryClient();
  const params = useLocalSearchParams<{
    editId?: string;
    sellFarmId?: string;
    sellCropId?: string;
    sellTitle?: string;
    sellVariety?: string;
  }>();
  const { colors } = useTheme();
  const { addItem, count: cartCount } = useCart();

  const [tab, setTab] = useState<"discover" | "mine" | "saved">("discover");
  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  const [search, setSearch] = useState("");
  const [locationQuery, setLocationQuery] = useState("");
  const [category, setCategory] = useState("");
  const [organicOnly, setOrganicOnly] = useState(false);
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sortBy, setSortBy] = useState("-created_at");
  const [notice, setNotice] = useState("");

  // Buyer GPS discovery state
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [radiusKm, setRadiusKm] = useState("50");
  const [locBusy, setLocBusy] = useState(false);
  const [locMsg, setLocMsg] = useState("");
  const [mapSelected, setMapSelected] = useState<ProduceListing | null>(null);

  // Create / Edit listing modal & media upload state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingListing, setEditingListing] = useState<ProduceListing | null>(null);
  const [formError, setFormError] = useState("");
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [pickedPhotos, setPickedPhotos] = useState<SelectedPhotoFile[]>([]);
  const [primaryPhotoIdx, setPrimaryPhotoIdx] = useState(0);

  // Listing form fields
  const [title, setTitle] = useState("");
  const [lCat, setLCat] = useState("vegetable");
  const [variety, setVariety] = useState("");
  const [price, setPrice] = useState("");
  const [unit, setUnit] = useState("kg");
  const [qty, setQty] = useState("");
  const [minQty, setMinQty] = useState("1");
  const [availabilityStatus, setAvailabilityStatus] = useState("available");
  const [availableFrom, setAvailableFrom] = useState("");
  const [linkedFarmId, setLinkedFarmId] = useState("");
  const [linkedCropId, setLinkedCropId] = useState("");
  const [location, setLocation] = useState("");
  const [district, setDistrict] = useState("");
  const [stateName, setStateName] = useState("");
  const [countryName, setCountryName] = useState("India");
  const [postalCode, setPostalCode] = useState("");
  const [sellerCoords, setSellerCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [sellerLocBusy, setSellerLocBusy] = useState(false);
  const [description, setDescription] = useState("");
  const [isOrganic, setIsOrganic] = useState(false);

  const farmsQuery = useQuery({ queryKey: ["farms"], queryFn: () => listFarms() });
  const cropsQuery = useQuery({ queryKey: ["crops"], queryFn: () => listCrops() });
  const farms = farmsQuery.data ?? [];
  const crops = cropsQuery.data ?? [];
  const cropsForFarm = useMemo(
    () => crops.filter((c) => !linkedFarmId || c.farm === linkedFarmId),
    [crops, linkedFarmId],
  );

  // Allow prefilled launch from Crop / Harvest management
  useEffect(() => {
    if (params.sellTitle || params.sellCropId) {
      setEditingListing(null);
      setTitle(params.sellTitle ?? "");
      setVariety(params.sellVariety ?? "");
      setLinkedFarmId(params.sellFarmId ?? "");
      setLinkedCropId(params.sellCropId ?? "");
      const matchedFarm = farms.find((f) => f.id === params.sellFarmId);
      if (matchedFarm?.location) setLocation(matchedFarm.location);
      setModalOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.sellCropId, params.sellFarmId, params.sellTitle]);

  const discoverQuery = useQuery({
    queryKey: [
      "listings",
      "discover",
      search,
      locationQuery,
      category,
      organicOnly,
      minPrice,
      maxPrice,
      sortBy,
      coords?.lat,
      coords?.lng,
      radiusKm,
    ],
    queryFn: () =>
      listListings({
        search: search.trim(),
        location: locationQuery.trim(),
        category,
        organic: organicOnly,
        min_price: minPrice.trim() || undefined,
        max_price: maxPrice.trim() || undefined,
        lat: coords?.lat,
        lng: coords?.lng,
        radius_km: coords && radiusKm !== "any" ? Number(radiusKm) : undefined,
        ordering: sortBy === "distance" && !coords ? "-created_at" : sortBy,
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

  useEffect(() => {
    if (!params.editId) return;
    if (tab !== "mine") {
      setTab("mine");
      return;
    }
    const found = (mineQuery.data ?? []).find((l) => l.id === params.editId);
    if (found && editingListing?.id !== found.id) {
      openEdit(found);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.editId, tab, mineQuery.data]);

  const saveMutation = useMutation({
    mutationFn: toggleSaveListing,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["listings"] }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteListing,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["listings"] });
      setNotice("Listing removed.");
    },
  });

  const saveListingMutation = useMutation({
    mutationFn: async () => {
      const selectedPhoto = pickedPhotos[primaryPhotoIdx] ?? pickedPhotos[0] ?? null;
      const payload = {
        title: title.trim(),
        category: lCat,
        variety: variety.trim(),
        price_per_unit: price.trim(),
        unit,
        quantity_available: qty.trim(),
        min_order_quantity: minQty.trim() || "1",
        availability_status: availabilityStatus,
        available_from: availableFrom.trim() || null,
        farm: linkedFarmId || null,
        crop: linkedCropId || null,
        location_name: location.trim(),
        district: district.trim(),
        state: stateName.trim(),
        country: countryName.trim(),
        postal_code: postalCode.trim(),
        latitude: sellerCoords?.lat ?? null,
        longitude: sellerCoords?.lng ?? null,
        description: description.trim(),
        is_organic: isOrganic,
      };
      if (editingListing) {
        return updateListing(
          editingListing.id,
          payload,
          selectedPhoto,
          selectedPhoto ? (pct) => setUploadProgress(pct) : undefined,
        );
      }
      return createListing(
        payload,
        selectedPhoto,
        selectedPhoto ? (pct) => setUploadProgress(pct) : undefined,
      );
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["listings"] });
      setModalOpen(false);
      setEditingListing(null);
      resetForm();
      setNotice(editingListing ? "Listing updated." : "Produce listing published!");
      setTab("mine");
    },
    onError: (err) => {
      setUploadProgress(null);
      setFormError(err instanceof Error ? err.message : "Could not save listing.");
    },
  });

  function resetForm() {
    setTitle("");
    setLCat("vegetable");
    setVariety("");
    setPrice("");
    setUnit("kg");
    setQty("");
    setMinQty("1");
    setAvailabilityStatus("available");
    setAvailableFrom("");
    setLinkedFarmId("");
    setLinkedCropId("");
    setLocation("");
    setDistrict("");
    setStateName("");
    setCountryName("India");
    setPostalCode("");
    setSellerCoords(null);
    setDescription("");
    setIsOrganic(false);
    setPickedPhotos([]);
    setPrimaryPhotoIdx(0);
    setUploadProgress(null);
    setFormError("");
  }

  function openCreate() {
    setEditingListing(null);
    resetForm();
    setModalOpen(true);
  }

  function openEdit(item: ProduceListing) {
    setEditingListing(item);
    setTitle(item.title);
    setLCat(item.category);
    setVariety(item.variety);
    setPrice(item.price_per_unit);
    setUnit(item.unit);
    setQty(item.quantity_available);
    setMinQty(item.min_order_quantity);
    setAvailabilityStatus(item.availability_status);
    setAvailableFrom(item.available_from ?? "");
    setLinkedFarmId(item.farm ?? "");
    setLinkedCropId(item.crop ?? "");
    setLocation(item.location_name);
    setDistrict(item.district);
    setStateName(item.state);
    setCountryName(item.country || "India");
    setPostalCode(item.postal_code);
    setSellerCoords(
      item.latitude != null && item.longitude != null
        ? { lat: item.latitude, lng: item.longitude }
        : null,
    );
    setDescription(item.description);
    setIsOrganic(item.is_organic);
    setPickedPhotos([]);
    setPrimaryPhotoIdx(0);
    setUploadProgress(null);
    setFormError("");
    setModalOpen(true);
  }

  async function detectBuyerLocation() {
    setLocBusy(true);
    setLocMsg("Requesting GPS location...");
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setLocMsg("Location permission denied. Enter your village, city, or PIN manually.");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const lat = Number(pos.coords.latitude.toFixed(5));
      const lng = Number(pos.coords.longitude.toFixed(5));
      setCoords({ lat, lng });
      setSortBy("distance");
      setLocationQuery("");
      setLocMsg(`Showing produce near ${lat.toFixed(3)}, ${lng.toFixed(3)}`);
    } catch {
      setLocMsg("Unable to read GPS coordinates. Try searching by place or PIN code.");
    } finally {
      setLocBusy(false);
    }
  }

  async function detectSellerPickupLocation() {
    setFormError("");
    setSellerLocBusy(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setFormError("Location permission denied. Enter pickup address manually.");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const lat = Number(pos.coords.latitude.toFixed(5));
      const lng = Number(pos.coords.longitude.toFixed(5));
      setSellerCoords({ lat, lng });

      const places = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng }).catch(() => []);
      const first = places[0];
      if (first) {
        if (!location.trim()) setLocation(first.city || first.subregion || first.name || "");
        if (!district.trim() && first.subregion) setDistrict(first.subregion);
        if (!stateName.trim() && first.region) setStateName(first.region);
        if (first.country) setCountryName(first.country);
        if (!postalCode.trim() && first.postalCode) setPostalCode(first.postalCode);
      }
    } catch {
      setFormError("Could not capture GPS location.");
    } finally {
      setSellerLocBusy(false);
    }
  }

  async function captureCameraPhoto() {
    setFormError("");
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (perm.status !== "granted") {
        setFormError("Camera permission denied. Enable camera access in Android Settings.");
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        quality: 0.85,
        allowsEditing: true,
      });
      if (!res.canceled && res.assets.length > 0) {
        const added = res.assets.map((a, i) => mapPickerAsset(a, i));
        setPickedPhotos((prev) => {
          const next = [...prev, ...added];
          setPrimaryPhotoIdx(next.length - added.length);
          return next;
        });
      }
    } catch {
      setFormError("Unable to open camera on this device.");
    }
  }

  async function pickGalleryPhotos() {
    setFormError("");
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== "granted") {
        setFormError("Gallery permission denied. Enable photo access in Android Settings.");
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        selectionLimit: 5,
        quality: 0.85,
      });
      if (!res.canceled && res.assets.length > 0) {
        const added = res.assets.map((a, i) => mapPickerAsset(a, i));
        setPickedPhotos((prev) => [...prev, ...added]);
      }
    } catch {
      setFormError("Unable to open photo gallery.");
    }
  }

  const activeQuery = tab === "discover" ? discoverQuery : tab === "mine" ? mineQuery : savedQuery;
  const listings = activeQuery.data ?? [];

  const mappedListings = useMemo(
    () => listings.filter((item) => item.latitude != null && item.longitude != null),
    [listings],
  );

  const mapBounds = useMemo(() => {
    const lats = mappedListings.map((i) => i.latitude as number);
    const lngs = mappedListings.map((i) => i.longitude as number);
    if (coords) {
      lats.push(coords.lat);
      lngs.push(coords.lng);
    }
    if (!lats.length) return null;
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    return {
      minLat,
      latSpan: Math.max(0.05, maxLat - minLat),
      minLng,
      lngSpan: Math.max(0.05, maxLng - minLng),
    };
  }, [mappedListings, coords]);

  function pinStyle(lat: number, lng: number) {
    if (!mapBounds) return { left: "50%" as const, top: "50%" as const };
    const x = 12 + ((lng - mapBounds.minLng) / mapBounds.lngSpan) * 76;
    const y = 14 + (1 - (lat - mapBounds.minLat) / mapBounds.latSpan) * 72;
    return { left: `${x}%` as const, top: `${y}%` as const };
  }

  function openDirections(item: ProduceListing) {
    const dest =
      item.latitude != null && item.longitude != null
        ? `${item.latitude},${item.longitude}`
        : [item.location_name, item.district, item.state].filter(Boolean).join(", ");
    if (!dest) return;
    void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`);
  }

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
            <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
              <Pressable
                onPress={() => router.push("/enquiries")}
                style={[styles.cartBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
                accessibilityLabel="Open Marketplace Enquiries"
              >
                <MessageSquare size={17} color={colors.text} />
              </Pressable>
              <Pressable
                onPress={() => router.push("/cart")}
                style={[styles.cartBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
                accessibilityLabel="Open Cart"
              >
                <ShoppingCart size={17} color={colors.text} />
                {cartCount > 0 ? (
                  <View style={[styles.cartBadge, { backgroundColor: colors.primary }]}>
                    <Text style={styles.cartBadgeText}>{cartCount}</Text>
                  </View>
                ) : null}
              </Pressable>
              <Pressable
                style={[styles.addBtn, { backgroundColor: colors.primary }]}
                onPress={openCreate}
              >
                <Plus size={16} color="#fff" />
                <Text style={styles.addBtnText}>Sell</Text>
              </Pressable>
            </View>
          }
        />

        <SuccessBanner message={notice} />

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
                placeholder="Search produce or variety..."
                placeholderTextColor={colors.textLight}
                style={[styles.searchInput, { color: colors.text }]}
              />
            </View>
            <View style={[styles.searchWrap, { backgroundColor: colors.card, borderColor: colors.borderStrong }]}>
              <MapPin size={16} color={colors.textLight} />
              <TextInput
                value={locationQuery}
                onChangeText={(txt) => {
                  setLocationQuery(txt);
                  if (txt.trim() && coords) {
                    setCoords(null);
                    setLocMsg("");
                  }
                }}
                placeholder="Country, state, district, city, village or PIN..."
                placeholderTextColor={colors.textLight}
                style={[styles.searchInput, { color: colors.text }]}
              />
            </View>

            <View style={styles.priceFilterRow}>
              <View style={[styles.searchWrap, styles.halfInput, { backgroundColor: colors.card, borderColor: colors.borderStrong }]}>
                <TextInput
                  value={minPrice}
                  onChangeText={setMinPrice}
                  placeholder="Min ₹"
                  keyboardType="decimal-pad"
                  placeholderTextColor={colors.textLight}
                  style={[styles.searchInput, { color: colors.text }]}
                />
              </View>
              <View style={[styles.searchWrap, styles.halfInput, { backgroundColor: colors.card, borderColor: colors.borderStrong }]}>
                <TextInput
                  value={maxPrice}
                  onChangeText={setMaxPrice}
                  placeholder="Max ₹"
                  keyboardType="decimal-pad"
                  placeholderTextColor={colors.textLight}
                  style={[styles.searchInput, { color: colors.text }]}
                />
              </View>
            </View>

            <View style={styles.gpsRow}>
              <Pressable
                onPress={() => void detectBuyerLocation()}
                disabled={locBusy}
                style={[styles.gpsBtn, { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder }]}
              >
                <LocateFixed size={15} color={colors.primary} />
                <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary }}>
                  {locBusy ? "Detecting GPS..." : coords ? "Update GPS" : "Near Me (GPS)"}
                </Text>
              </Pressable>
              {coords ? (
                <Pressable
                  onPress={() => {
                    setCoords(null);
                    setLocMsg("");
                  }}
                  style={[styles.gpsBtn, { backgroundColor: colors.card, borderColor: colors.borderStrong }]}
                >
                  <X size={14} color={colors.textMuted} />
                  <Text style={{ fontSize: 12, fontWeight: "600", color: colors.textMuted }}>Clear GPS</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => setViewMode((v) => (v === "list" ? "map" : "list"))}
                style={[styles.gpsBtn, { backgroundColor: colors.card, borderColor: colors.borderStrong }]}
              >
                <MapIcon size={14} color={colors.primary} />
                <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary }}>
                  {viewMode === "list" ? "Map View" : "List View"}
                </Text>
              </Pressable>
            </View>

            {locMsg ? <Text style={{ fontSize: 12, color: colors.textMuted }}>{locMsg}</Text> : null}
            {coords ? <ChipRow value={radiusKm} onChange={setRadiusKm} options={RADIUS_OPTIONS} /> : null}
            <ChipRow value={sortBy} onChange={setSortBy} options={SORT_OPTIONS} />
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
                  : "Try expanding your GPS radius or clearing location filters."
            }
            actionLabel={tab === "mine" ? "Create listing" : undefined}
            onAction={tab === "mine" ? openCreate : undefined}
          />
        ) : tab === "discover" && viewMode === "map" ? (
          <View style={{ gap: spacing.md }}>
            <Card style={{ padding: spacing.sm }}>
              <View style={[styles.mapCanvas, { backgroundColor: colors.bgSubtle, borderColor: colors.border }]}>
                {coords && mapBounds ? (
                  <View
                    style={[
                      styles.userPin,
                      pinStyle(coords.lat, coords.lng),
                      { backgroundColor: colors.info, borderColor: colors.white },
                    ]}
                  />
                ) : null}
                {mappedListings.map((item) => {
                  const selectedPin = mapSelected?.id === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => setMapSelected(item)}
                      style={[
                        styles.mapPin,
                        pinStyle(item.latitude as number, item.longitude as number),
                        {
                          backgroundColor: selectedPin ? colors.primaryDark : colors.primary,
                          borderColor: colors.white,
                        },
                      ]}
                    >
                      <Text style={styles.mapPinText}>₹{Number(item.price_per_unit).toFixed(0)}</Text>
                    </Pressable>
                  );
                })}
                {mappedListings.length === 0 ? (
                  <Text style={{ fontSize: 12, color: colors.textMuted, textAlign: "center", padding: 20 }}>
                    No listings in this result have GPS pickup coordinates yet. Switch to List View to browse all.
                  </Text>
                ) : null}
              </View>
              <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 6 }}>
                {mappedListings.length} mapped pickup point(s) • Tap a pin to view &amp; navigate
              </Text>
            </Card>

            {mapSelected ? (
              <Card style={{ gap: 8 }}>
                <Text style={{ fontSize: 16, fontWeight: "800", color: colors.text }}>{mapSelected.title}</Text>
                <Text style={{ fontSize: 13, color: colors.primary, fontWeight: "700" }}>
                  {formatINR(mapSelected.price_per_unit)} / {mapSelected.unit}
                  {mapSelected.distance_km != null ? ` • ${mapSelected.distance_km} km away` : ""}
                </Text>
                <Text style={{ fontSize: 12, color: colors.textMuted }}>
                  {[mapSelected.location_name, mapSelected.district, mapSelected.state].filter(Boolean).join(", ")}
                </Text>
                <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: 4 }}>
                  <Button
                    label="View & Order"
                    compact
                    onPress={() => router.push(`/market/${mapSelected.id}`)}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="Navigate"
                    variant="secondary"
                    compact
                    onPress={() => openDirections(mapSelected)}
                  />
                </View>
              </Card>
            ) : null}
          </View>
        ) : (
          listings.map((item) => {
            const tone = orderStatusTone(item.availability_status, colors);
            return (
              <Pressable key={item.id} onPress={() => router.push(`/market/${item.id}`)} style={{ marginBottom: spacing.sm }}>
                <Card style={{ gap: 8 }}>
                  <PrivateListingImage listingId={item.id} hasPhoto={item.has_photo} height={136} />
                  <View style={styles.listingTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.listingTitle, { color: colors.text }]}>{item.title}</Text>
                      <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
                        by {item.seller_name}
                        {item.variety ? ` • ${item.variety}` : ""}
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
                    ) : (
                      <View style={{ flexDirection: "row", gap: 12 }}>
                        <Pressable
                          hitSlop={10}
                          onPress={(e) => {
                            e.stopPropagation?.();
                            openEdit(item);
                          }}
                          accessibilityLabel={`Edit ${item.title}`}
                        >
                          <Pencil size={17} color={colors.primary} />
                        </Pressable>
                        <Pressable
                          hitSlop={10}
                          onPress={(e) => {
                            e.stopPropagation?.();
                            Alert.alert("Delete listing?", `Remove "${item.title}"?`, [
                              { text: "Cancel", style: "cancel" },
                              {
                                text: "Delete",
                                style: "destructive",
                                onPress: () => deleteMutation.mutate(item.id),
                              },
                            ]);
                          }}
                          accessibilityLabel={`Delete ${item.title}`}
                        >
                          <Trash2 size={17} color={colors.danger} />
                        </Pressable>
                      </View>
                    )}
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
                    <Text style={{ fontSize: 12, color: colors.textMuted, flex: 1 }}>
                      {[item.location_name, item.district, item.state].filter(Boolean).join(", ") || "Location not specified"}
                      {item.distance_km != null ? ` • ${item.distance_km} km away` : ""}
                    </Text>
                    {(item.latitude != null && item.longitude != null) || item.location_name ? (
                      <Pressable hitSlop={8} onPress={() => openDirections(item)}>
                        <Navigation size={15} color={colors.primary} />
                      </Pressable>
                    ) : null}
                  </View>

                  <View style={styles.bottomRow}>
                    <View style={styles.tagRow}>
                      <Badge label={item.availability_status_label} bg={tone.bg} fg={tone.fg} />
                      {item.is_organic ? <Badge label="Organic" bg={colors.successSoft} fg={colors.success} /> : null}
                      {item.farm_name ? <Badge label={item.farm_name} bg={colors.bgSubtle} fg={colors.textSecondary} /> : null}
                    </View>
                    {!item.is_owner && !["sold_out", "paused"].includes(item.availability_status) ? (
                      <Button label="Add to Cart" variant="secondary" compact onPress={() => addItem(item)} />
                    ) : null}
                  </View>
                </Card>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {/* Create / Edit Listing Modal */}
      <Modal visible={modalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: colors.bg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {editingListing ? "Edit Listing" : "New Listing"}
              </Text>
              <Pressable onPress={() => setModalOpen(false)}>
                <X size={20} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <ErrorBanner message={formError} />

              <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Product Photos</Text>
              <View style={styles.photoBtnRow}>
                <Pressable
                  onPress={() => void captureCameraPhoto()}
                  style={[styles.photoBtn, { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder }]}
                >
                  <Camera size={16} color={colors.primary} />
                  <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary }}>Take Photo</Text>
                </Pressable>
                <Pressable
                  onPress={() => void pickGalleryPhotos()}
                  style={[styles.photoBtn, { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder }]}
                >
                  <ImageIcon size={16} color={colors.primary} />
                  <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary }}>Gallery</Text>
                </Pressable>
              </View>

              {pickedPhotos.length > 0 ? (
                <View style={{ marginBottom: spacing.md }}>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {pickedPhotos.map((p, idx) => {
                      const isPrimary = idx === primaryPhotoIdx;
                      return (
                        <View key={`${p.uri}-${idx}`} style={{ position: "relative" }}>
                          <Pressable onPress={() => setPrimaryPhotoIdx(idx)}>
                            <Image
                              source={{ uri: p.uri }}
                              style={[
                                styles.thumb,
                                { borderColor: isPrimary ? colors.primary : colors.borderStrong, borderWidth: isPrimary ? 2.5 : 1 },
                              ]}
                            />
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              setPickedPhotos((prev) => prev.filter((_, i) => i !== idx));
                              setPrimaryPhotoIdx(0);
                            }}
                            style={[styles.removeThumb, { backgroundColor: colors.danger }]}
                          >
                            <Trash2 size={11} color="#fff" />
                          </Pressable>
                        </View>
                      );
                    })}
                  </ScrollView>
                  <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 4 }}>
                    {pickedPhotos.length > 1
                      ? "Tap a thumbnail to pick the cover image."
                      : "Cover image ready for multipart upload."}
                  </Text>
                </View>
              ) : null}

              {uploadProgress !== null ? (
                <View style={{ marginBottom: spacing.md }}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary, marginBottom: 4 }}>
                    Uploading photo... {uploadProgress}%
                  </Text>
                  <View style={[styles.progressTrack, { backgroundColor: colors.bgSubtle }]}>
                    <View style={[styles.progressFill, { width: `${uploadProgress}%`, backgroundColor: colors.primary }]} />
                  </View>
                </View>
              ) : null}

              <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Fresh Organic Tomatoes" />
              <TextField label="Variety (optional)" value={variety} onChangeText={setVariety} placeholder="Desi / Hybrid" />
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

              {editingListing ? (
                <>
                  <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>Availability Status</Text>
                  <View style={{ marginBottom: spacing.md }}>
                    <ChipRow
                      value={availabilityStatus}
                      onChange={setAvailabilityStatus}
                      options={LISTING_AVAILABILITY}
                    />
                  </View>
                </>
              ) : null}

              <TextField
                label="Available from (YYYY-MM-DD, optional)"
                value={availableFrom}
                onChangeText={setAvailableFrom}
                placeholder="2026-12-26"
              />

              {farms.length > 0 ? (
                <View style={{ marginBottom: spacing.md }}>
                  <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>
                    Link to Farm (optional)
                  </Text>
                  <ChipRow
                    value={linkedFarmId}
                    onChange={(nextFarm) => {
                      setLinkedFarmId(nextFarm);
                      setLinkedCropId("");
                      const found = farms.find((f) => f.id === nextFarm);
                      if (found && !location.trim()) setLocation(found.location);
                    }}
                    options={[
                      { value: "", label: "No Farm Link" },
                      ...farms.map((f) => ({ value: f.id, label: f.name })),
                    ]}
                  />
                </View>
              ) : null}

              {cropsForFarm.length > 0 && linkedFarmId ? (
                <View style={{ marginBottom: spacing.md }}>
                  <Text style={[styles.pickerLabel, { color: colors.textSecondary }]}>
                    Link to Crop (optional)
                  </Text>
                  <ChipRow
                    value={linkedCropId}
                    onChange={(nextCrop) => {
                      setLinkedCropId(nextCrop);
                      const foundCrop = cropsForFarm.find((c) => c.id === nextCrop);
                      if (foundCrop && !variety.trim() && foundCrop.variety) setVariety(foundCrop.variety);
                    }}
                    options={[
                      { value: "", label: "No Crop Link" },
                      ...cropsForFarm.map((c) => ({ value: c.id, label: c.name })),
                    ]}
                  />
                </View>
              ) : null}

              <Pressable
                onPress={() => void detectSellerPickupLocation()}
                disabled={sellerLocBusy}
                style={[styles.gpsBtn, { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder, marginBottom: spacing.md, alignSelf: "flex-start" }]}
              >
                <LocateFixed size={15} color={colors.primary} />
                <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary }}>
                  {sellerLocBusy
                    ? "Reading GPS..."
                    : sellerCoords
                      ? `GPS Pin: ${sellerCoords.lat.toFixed(3)}, ${sellerCoords.lng.toFixed(3)}`
                      : "Use Current GPS for Pickup Pin"}
                </Text>
              </Pressable>

              <TextField label="Village / City" value={location} onChangeText={setLocation} placeholder="Village / Mandi / City" />
              <TextField label="District (optional)" value={district} onChangeText={setDistrict} placeholder="District" />
              <TextField label="State (optional)" value={stateName} onChangeText={setStateName} placeholder="State" />
              <TextField label="Country (optional)" value={countryName} onChangeText={setCountryName} placeholder="India" />
              <TextField label="PIN / Postal code (optional)" value={postalCode} onChangeText={setPostalCode} placeholder="507101" />
              <TextField label="Description" value={description} onChangeText={setDescription} multiline placeholder="Freshness, grade, packing..." />
              <View style={styles.organicRowModal}>
                <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textSecondary }}>Organic produce</Text>
                <Switch value={isOrganic} onValueChange={setIsOrganic} trackColor={{ true: colors.primary, false: colors.borderStrong }} />
              </View>
              <Button
                label={editingListing ? "Save Changes" : "Publish listing"}
                loading={saveListingMutation.isPending}
                disabled={!title.trim() || !price.trim() || !qty.trim() || !location.trim()}
                onPress={() => saveListingMutation.mutate()}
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
    width: 36,
    height: 36,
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
  priceFilterRow: { flexDirection: "row", gap: spacing.sm },
  halfInput: { flex: 1 },
  searchInput: { flex: 1, fontSize: 14 },
  gpsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  gpsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  mapCanvas: {
    height: 240,
    borderRadius: radius.md,
    borderWidth: 1,
    position: "relative",
    overflow: "hidden",
    justifyContent: "center",
  },
  userPin: {
    position: "absolute",
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    marginLeft: -7,
    marginTop: -7,
  },
  mapPin: {
    position: "absolute",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1.5,
    marginLeft: -22,
    marginTop: -12,
  },
  mapPinText: { color: "#fff", fontSize: 11, fontWeight: "800" },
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
  photoBtnRow: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.md },
  photoBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 11,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  thumb: { width: 76, height: 76, borderRadius: 10 },
  removeThumb: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  progressTrack: { height: 8, borderRadius: 4, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 4 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  modalSheet: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.xl, maxHeight: "90%" },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.lg },
  modalTitle: { fontSize: 20, fontWeight: "800" },
});
