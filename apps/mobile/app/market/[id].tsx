import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { Flag, Heart, MapPin, MessageSquare, Navigation, Pencil, Phone } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  createEnquiry,
  createOrder,
  deleteListing,
  getListing,
  getListingContact,
  getMarketplacePaymentConfig,
  reportListing,
  toggleSaveListing,
  updateListing,
} from "../../src/api";
import { useAuth } from "../../src/auth-context";
import { useCart } from "../../src/cart-context";
import { PrivateListingImage } from "../../src/components/listing-photo";
import {
  Badge,
  Button,
  Card,
  ChipRow,
  ErrorBanner,
  LoadingView,
  SegmentedControl,
  SuccessBanner,
  TextField,
} from "../../src/components/ui";
import {
  LISTING_AVAILABILITY,
  PICKUP_TIME_SLOTS,
  REPORT_REASONS,
  dateOffsetISO,
  formatINR,
  orderStatusTone,
  todayISO,
} from "../../src/format";
import { spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";
import type { ListingContact } from "../../src/types";

export default function ListingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const { profile } = useAuth();
  const { addItem } = useCart();

  const [contact, setContact] = useState<ListingContact | null>(null);
  const [qty, setQty] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"online_upi" | "pay_at_pickup">("online_upi");
  const [deliveryLocation, setDeliveryLocation] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [pickupDate, setPickupDate] = useState("");
  const [pickupTimeSlot, setPickupTimeSlot] = useState("09:00 AM - 12:00 PM");
  const [notes, setNotes] = useState("");
  const orderLockRef = useRef(false);
  const orderIdemRef = useRef(`ord-${Date.now()}`);

  // Enquiry & Report state
  const [enquiryMsg, setEnquiryMsg] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("Inaccurate information");
  const [reportDetails, setReportDetails] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const listingQuery = useQuery({
    queryKey: ["listing", id],
    queryFn: () => getListing(id!),
    enabled: Boolean(id),
  });

  const paymentConfigQuery = useQuery({
    queryKey: ["marketplace-payment-config"],
    queryFn: getMarketplacePaymentConfig,
  });

  useEffect(() => {
    if (!contactPhone && profile?.mobile_number) {
      setContactPhone(profile.mobile_number);
    }
  }, [contactPhone, profile?.mobile_number]);

  useEffect(() => {
    orderIdemRef.current = `ord-${id}-${Date.now()}`;
  }, [id, qty, paymentMethod, pickupDate, pickupTimeSlot]);

  const saveMutation = useMutation({
    mutationFn: () => toggleSaveListing(id!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["listing", id] });
      void qc.invalidateQueries({ queryKey: ["listings"] });
    },
  });

  const contactMutation = useMutation({
    mutationFn: () => getListingContact(id!),
    onSuccess: (data) => setContact(data),
    onError: (err) => setError(err instanceof Error ? err.message : "Could not load seller contact."),
  });

  const statusMutation = useMutation({
    mutationFn: (availability_status: string) => updateListing(id!, { availability_status }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["listing", id] });
      void qc.invalidateQueries({ queryKey: ["listings"] });
      setSuccess("Listing availability updated.");
      setError("");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not update listing status."),
  });

  const orderMutation = useMutation({
    mutationFn: () =>
      createOrder(
        {
          listing: id!,
          quantity: qty.trim(),
          payment_method: paymentMethod,
          delivery_location: deliveryLocation.trim(),
          contact_phone: contactPhone.trim(),
          notes: notes.trim(),
          ...(pickupDate.trim() ? { pickup_date: pickupDate.trim(), pickup_time_slot: pickupTimeSlot } : {}),
        },
        orderIdemRef.current,
      ),
    onSuccess: (order) => {
      orderLockRef.current = false;
      orderIdemRef.current = `ord-${id}-${Date.now()}`;
      void qc.invalidateQueries({ queryKey: ["orders"] });
      void qc.invalidateQueries({ queryKey: ["listings"] });
      void qc.invalidateQueries({ queryKey: ["listing", id] });
      void qc.invalidateQueries({ queryKey: ["notifications-feed"] });
      setSuccess("Order request placed!");
      router.replace(`/orders/${order.id}`);
    },
    onError: (err) => {
      orderLockRef.current = false;
      setError(err instanceof Error ? err.message : "Could not place order.");
    },
  });

  const enquiryMutation = useMutation({
    mutationFn: () => createEnquiry(id!, enquiryMsg.trim()),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["enquiries"] });
      setEnquiryMsg("");
      setSuccess("Enquiry sent to seller! Track replies in Marketplace Enquiries.");
      setError("");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not send enquiry."),
  });

  const reportMutation = useMutation({
    mutationFn: () => reportListing(id!, { reason: reportReason, details: reportDetails.trim() }),
    onSuccess: () => {
      setReportOpen(false);
      setReportDetails("");
      setSuccess("Listing report submitted for admin review.");
      setError("");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not submit report."),
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteListing(id!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["listings"] });
      router.back();
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not delete listing."),
  });

  if (listingQuery.isLoading) return <LoadingView label="Loading listing..." />;
  if (listingQuery.isError || !listingQuery.data) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg, flex: 1 }]}>
        <ErrorBanner message={listingQuery.error instanceof Error ? listingQuery.error.message : "Listing not found."} />
      </View>
    );
  }

  const item = listingQuery.data;
  const tone = orderStatusTone(item.availability_status, colors);
  const parsedQty = Number(qty || 0);
  const estTotal = !Number.isNaN(parsedQty) && parsedQty > 0 ? parsedQty * Number(item.price_per_unit) : 0;
  const paymentConfig = paymentConfigQuery.data;
  const discountPct =
    paymentMethod === "online_upi" ? Number(paymentConfig?.advance_discount_percent ?? 0) : 0;
  const discountAmt = estTotal > 0 && discountPct > 0 ? (estTotal * discountPct) / 100 : 0;
  const finalPayable = Math.max(0, estTotal - discountAmt);
  const locationText = [item.location_name, item.district, item.state, item.country, item.postal_code]
    .filter(Boolean)
    .join(", ");

  async function openDirections() {
    const dest =
      item.latitude != null && item.longitude != null
        ? `${item.latitude},${item.longitude}`
        : locationText;
    if (!dest) return;
    await Linking.openURL(
      `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`,
    ).catch(() => setError("Unable to open Google Maps."));
  }

  const quickDateChoices = [
    { value: "", label: "No date" },
    { value: dateOffsetISO(0), label: "Today" },
    { value: dateOffsetISO(1), label: "Tomorrow" },
    { value: dateOffsetISO(2), label: "+2 Days" },
    { value: dateOffsetISO(3), label: "+3 Days" },
  ];

  return (
    <ScrollView
      contentContainerStyle={[styles.container, { backgroundColor: colors.bg }]}
      keyboardShouldPersistTaps="handled"
    >
      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <Card style={styles.card}>
        <View style={{ marginBottom: spacing.md }}>
          <PrivateListingImage listingId={item.id} hasPhoto={item.has_photo} height={200} />
        </View>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text>
            <Text style={[styles.seller, { color: colors.textMuted }]}>
              Sold by {item.seller_name}
              {item.variety ? ` • Variety: ${item.variety}` : ""}
            </Text>
          </View>
          {!item.is_owner ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Pressable onPress={() => saveMutation.mutate()} style={{ padding: 6 }} accessibilityLabel="Save listing">
                <Heart
                  size={21}
                  color={item.is_saved ? colors.danger : colors.textMuted}
                  fill={item.is_saved ? colors.danger : "transparent"}
                />
              </Pressable>
              <Pressable
                onPress={() => setReportOpen((v) => !v)}
                style={{ padding: 6 }}
                accessibilityLabel="Report listing"
              >
                <Flag size={19} color={reportOpen ? colors.danger : colors.textMuted} />
              </Pressable>
            </View>
          ) : null}
        </View>

        <Text style={[styles.price, { color: colors.primary }]}>
          {formatINR(item.price_per_unit)}
          <Text style={[styles.priceUnit, { color: colors.textMuted }]}> / {item.unit}</Text>
        </Text>

        <View style={styles.badges}>
          <Badge label={item.availability_status_label} bg={tone.bg} fg={tone.fg} />
          <Badge label={item.category_label} bg={colors.bgSubtle} fg={colors.textSecondary} />
          {item.is_organic ? <Badge label="Organic" bg={colors.successSoft} fg={colors.success} /> : null}
          {item.farm_name ? <Badge label={item.farm_name} bg={colors.primarySoft} fg={colors.primary} /> : null}
        </View>

        <View style={styles.metaRow}>
          <MapPin size={14} color={colors.textMuted} />
          <Text style={[styles.metaText, { color: colors.textMuted, flex: 1 }]}>
            {locationText || "Location not specified"}
          </Text>
        </View>
        {item.distance_km != null ? (
          <Text style={{ fontSize: 12, color: colors.primary, fontWeight: "700", marginTop: 4 }}>
            {item.distance_km} km away
          </Text>
        ) : null}
        {(item.latitude != null && item.longitude != null) || locationText ? (
          <Pressable
            onPress={() => void openDirections()}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              marginTop: spacing.sm,
              alignSelf: "flex-start",
              paddingHorizontal: 12,
              paddingVertical: 7,
              borderRadius: 999,
              backgroundColor: colors.primarySoft,
            }}
          >
            <Navigation size={13} color={colors.primary} />
            <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary }}>
              Navigate to Pickup Location
            </Text>
          </Pressable>
        ) : null}

        <View style={[styles.stockRow, { borderTopColor: colors.border }]}>
          <Text style={[styles.stockText, { color: colors.textSecondary }]}>
            Available: {item.quantity_available} {item.unit}
          </Text>
          <Text style={[styles.stockText, { color: colors.textSecondary }]}>
            Min order: {item.min_order_quantity} {item.unit}
          </Text>
        </View>

        {item.description ? <Text style={[styles.desc, { color: colors.textSecondary }]}>{item.description}</Text> : null}

        {!contact ? (
          <Button
            label="Show seller contact"
            variant="secondary"
            compact
            loading={contactMutation.isPending}
            onPress={() => contactMutation.mutate()}
            style={{ marginTop: spacing.md }}
          />
        ) : (
          <View style={[styles.contactBox, { backgroundColor: colors.primarySoft }]}>
            <View style={styles.metaRow}>
              <Phone size={14} color={colors.primary} />
              <Text style={[styles.contactText, { color: colors.primary }]}>
                {contact.mobile_number || "No phone provided"}
              </Text>
            </View>
            <Text style={[styles.metaText, { color: colors.textMuted }]}>{contact.email}</Text>
          </View>
        )}
      </Card>

      {reportOpen && !item.is_owner ? (
        <Card style={[styles.card, { borderColor: colors.danger }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Report Listing</Text>
          <Text style={[styles.helperText, { color: colors.textMuted }]}>
            Flag inaccurate pricing, misleading info, or spam for moderation.
          </Text>
          <View style={{ marginBottom: spacing.md }}>
            <ChipRow value={reportReason} onChange={setReportReason} options={REPORT_REASONS} />
          </View>
          <TextField
            label="Additional details (optional)"
            value={reportDetails}
            onChangeText={setReportDetails}
            multiline
            placeholder="Describe the issue..."
          />
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Button
              label="Submit Report"
              variant="danger"
              compact
              loading={reportMutation.isPending}
              onPress={() => reportMutation.mutate()}
              style={{ flex: 1 }}
            />
            <Button label="Cancel" variant="ghost" compact onPress={() => setReportOpen(false)} />
          </View>
        </Card>
      ) : null}

      {item.is_owner ? (
        <View style={{ gap: spacing.md }}>
          <Card>
            <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: spacing.sm }]}>
              Availability Status
            </Text>
            <ChipRow
              value={item.availability_status}
              onChange={(next) => statusMutation.mutate(next)}
              options={LISTING_AVAILABILITY}
            />
          </Card>
          <Button
            label="Edit Listing Details & Photo"
            variant="secondary"
            onPress={() =>
              router.push({
                pathname: "/(tabs)/market",
                params: { editId: item.id },
              })
            }
          />
          <Button
            label="Delete listing"
            variant="danger"
            loading={deleteMutation.isPending}
            onPress={() =>
              Alert.alert("Delete listing?", `Remove "${item.title}" from the marketplace?`, [
                { text: "Cancel", style: "cancel" },
                { text: "Delete", style: "destructive", onPress: () => deleteMutation.mutate() },
              ])
            }
          />
        </View>
      ) : (
        <>
          <Card style={styles.card}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Place Order Request</Text>
            <Text style={[styles.helperText, { color: colors.textMuted }]}>
              Inventory is reserved only after the seller approves your request.
            </Text>

            <TextField
              label={`Quantity (${item.unit})`}
              value={qty}
              onChangeText={setQty}
              keyboardType="decimal-pad"
              placeholder={`Min ${item.min_order_quantity}`}
            />

            <Text style={[styles.label, { color: colors.textSecondary }]}>Payment method</Text>
            <View style={{ marginBottom: spacing.md }}>
              <SegmentedControl
                value={paymentMethod}
                onChange={setPaymentMethod}
                options={[
                  { value: "online_upi", label: "Online / UPI" },
                  { value: "pay_at_pickup", label: "Pay at Pickup" },
                ]}
              />
            </View>

            <TextField
              label="Delivery / pickup location (optional)"
              value={deliveryLocation}
              onChangeText={setDeliveryLocation}
              placeholder="Your address or pickup point"
            />
            <TextField
              label="Contact phone (optional)"
              value={contactPhone}
              onChangeText={setContactPhone}
              keyboardType="phone-pad"
              placeholder="+91 98765 43210"
            />

            <Text style={[styles.label, { color: colors.textSecondary }]}>Quick Pickup Date</Text>
            <View style={{ marginBottom: spacing.sm }}>
              <ChipRow value={pickupDate} onChange={setPickupDate} options={quickDateChoices} />
            </View>
            <TextField
              label="Pickup date (optional, YYYY-MM-DD)"
              value={pickupDate}
              onChangeText={setPickupDate}
              placeholder={todayISO()}
            />
            {pickupDate.trim() ? (
              <View style={{ marginBottom: spacing.md }}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Pickup time slot</Text>
                <ChipRow
                  value={pickupTimeSlot}
                  onChange={setPickupTimeSlot}
                  options={PICKUP_TIME_SLOTS}
                />
              </View>
            ) : null}
            <TextField
              label="Notes for seller (optional)"
              value={notes}
              onChangeText={setNotes}
              multiline
              placeholder="Preferred pickup time, packaging..."
            />

            {estTotal > 0 ? (
              <View style={[styles.totalBlock, { borderTopColor: colors.border }]}>
                <View style={styles.totalRow}>
                  <Text style={[styles.totalLabel, { color: colors.textMuted }]}>Subtotal</Text>
                  <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>
                    {formatINR(estTotal)}
                  </Text>
                </View>
                {discountAmt > 0 ? (
                  <View style={styles.totalRow}>
                    <Text style={{ fontSize: 13, fontWeight: "600", color: colors.success }}>
                      Advance UPI Discount ({discountPct}%)
                    </Text>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: colors.success }}>
                      -{formatINR(discountAmt)}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.totalRow}>
                  <Text style={[styles.totalLabel, { color: colors.textSecondary }]}>
                    Estimated payable
                  </Text>
                  <Text style={[styles.totalValue, { color: colors.primary }]}>
                    {formatINR(finalPayable)}
                  </Text>
                </View>
              </View>
            ) : null}

            {paymentMethod === "online_upi" && paymentConfig && !paymentConfig.online_upi_enabled ? (
              <Text style={{ fontSize: 11, color: colors.warning, fontWeight: "600", marginBottom: spacing.sm }}>
                Note: Server Razorpay UPI keys are not configured yet — you can place the request now or choose Pay at Pickup.
              </Text>
            ) : null}

            <Button
              label="Send order request"
              loading={orderMutation.isPending}
              disabled={
                !qty.trim() ||
                parsedQty <= 0 ||
                !["available", "low_stock"].includes(item.availability_status)
              }
              onPress={() => {
                if (orderLockRef.current || orderMutation.isPending) return;
                setError("");
                const minQ = Number(item.min_order_quantity || 1);
                const maxQ = Number(item.quantity_available || 0);
                if (parsedQty < minQ) {
                  setError(`Minimum order is ${item.min_order_quantity} ${item.unit}.`);
                  return;
                }
                if (parsedQty > maxQ) {
                  setError(`Only ${item.quantity_available} ${item.unit} currently available.`);
                  return;
                }
                if (pickupDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(pickupDate.trim())) {
                  setError("Enter pickup date in YYYY-MM-DD format (e.g. 2026-12-26).");
                  return;
                }
                orderLockRef.current = true;
                orderMutation.mutate();
              }}
            />
            <Button
              label="Add to Cart"
              variant="secondary"
              onPress={() => {
                addItem(item, parsedQty > 0 ? parsedQty : undefined);
                setSuccess("Added to cart!");
              }}
              style={{ marginTop: spacing.sm }}
            />
          </Card>

          <Card style={styles.card}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 }}>
              <MessageSquare size={17} color={colors.primary} />
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Ask Seller (Enquiry)</Text>
            </View>
            <Text style={[styles.helperText, { color: colors.textMuted }]}>
              Ask about freshness, bulk pricing, or pickup timing before placing an order.
            </Text>
            <TextField
              label="Your message"
              value={enquiryMsg}
              onChangeText={setEnquiryMsg}
              multiline
              placeholder="Is morning pickup available? Bulk rate for 50 kg?"
            />
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <Button
                label="Send Enquiry"
                compact
                loading={enquiryMutation.isPending}
                disabled={!enquiryMsg.trim()}
                onPress={() => enquiryMutation.mutate()}
                style={{ flex: 1 }}
              />
              <Button
                label="View Replies"
                variant="secondary"
                compact
                onPress={() => router.push("/enquiries")}
              />
            </View>
          </Card>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, paddingBottom: 40, flexGrow: 1 },
  card: { marginBottom: spacing.lg },
  topRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  title: { fontSize: 22, fontWeight: "800" },
  seller: { fontSize: 13, marginTop: 2 },
  price: { fontSize: 24, fontWeight: "800", marginTop: spacing.md },
  priceUnit: { fontSize: 14, fontWeight: "500" },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: spacing.md },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  metaText: { fontSize: 13 },
  stockRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
  },
  stockText: { fontSize: 13, fontWeight: "600" },
  desc: { fontSize: 13, lineHeight: 20, marginTop: spacing.md },
  contactBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: 10,
    gap: 4,
  },
  contactText: { fontSize: 14, fontWeight: "700" },
  sectionTitle: { fontSize: 17, fontWeight: "800" },
  helperText: { fontSize: 12, marginTop: 4, marginBottom: spacing.md },
  label: { fontSize: 12, fontWeight: "600", marginBottom: 6 },
  totalBlock: {
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    gap: 6,
    marginBottom: spacing.sm,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  totalLabel: { fontSize: 13, fontWeight: "600" },
  totalValue: { fontSize: 20, fontWeight: "800" },
});
