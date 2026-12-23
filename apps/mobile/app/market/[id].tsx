import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Heart, MapPin, Phone } from "lucide-react-native";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  createOrder,
  deleteListing,
  getListing,
  getListingContact,
  toggleSaveListing,
} from "../../src/api";
import { useCart } from "../../src/cart-context";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingView,
  SegmentedControl,
  SuccessBanner,
  TextField,
} from "../../src/components/ui";
import { formatINR, orderStatusTone } from "../../src/format";
import type { ListingContact } from "../../src/types";
import { colors, spacing } from "../../src/theme";

export default function ListingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const { addItem } = useCart();
  const [contact, setContact] = useState<ListingContact | null>(null);
  const [qty, setQty] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"online_upi" | "pay_at_pickup">("online_upi");
  const [deliveryLocation, setDeliveryLocation] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const listingQuery = useQuery({
    queryKey: ["listing", id],
    queryFn: () => getListing(id!),
    enabled: Boolean(id),
  });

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

  const orderMutation = useMutation({
    mutationFn: () =>
      createOrder({
        listing: id!,
        quantity: qty.trim(),
        payment_method: paymentMethod,
        delivery_location: deliveryLocation.trim(),
        contact_phone: contactPhone.trim(),
        notes: notes.trim(),
      }),
    onSuccess: (order) => {
      void qc.invalidateQueries({ queryKey: ["orders"] });
      setSuccess("Order request placed!");
      router.replace(`/orders/${order.id}`);
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not place order."),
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
      <View style={styles.container}>
        <ErrorBanner message={listingQuery.error instanceof Error ? listingQuery.error.message : "Listing not found."} />
      </View>
    );
  }

  const item = listingQuery.data;
  const tone = orderStatusTone(item.availability_status);
  const parsedQty = Number(qty || 0);
  const estTotal = !Number.isNaN(parsedQty) && parsedQty > 0 ? parsedQty * Number(item.price_per_unit) : 0;

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <Card style={styles.card}>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.seller}>Sold by {item.seller_name}</Text>
          </View>
          {!item.is_owner ? (
            <Pressable onPress={() => saveMutation.mutate()} style={{ padding: 6 }}>
              <Heart
                size={22}
                color={item.is_saved ? colors.danger : colors.textMuted}
                fill={item.is_saved ? colors.danger : "transparent"}
              />
            </Pressable>
          ) : null}
        </View>

        <Text style={styles.price}>
          {formatINR(item.price_per_unit)}
          <Text style={styles.priceUnit}> / {item.unit}</Text>
        </Text>

        <View style={styles.badges}>
          <Badge label={item.availability_status_label} bg={tone.bg} fg={tone.fg} />
          <Badge label={item.category_label} bg={colors.bgSubtle} fg={colors.textSecondary} />
          {item.is_organic ? <Badge label="Organic" bg={colors.successSoft} fg={colors.success} /> : null}
        </View>

        <View style={styles.metaRow}>
          <MapPin size={14} color={colors.textMuted} />
          <Text style={styles.metaText}>
            {[item.location_name, item.district, item.state].filter(Boolean).join(", ") || "Location not specified"}
          </Text>
        </View>

        <View style={styles.stockRow}>
          <Text style={styles.stockText}>Available: {item.quantity_available} {item.unit}</Text>
          <Text style={styles.stockText}>Min order: {item.min_order_quantity} {item.unit}</Text>
        </View>

        {item.description ? <Text style={styles.desc}>{item.description}</Text> : null}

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
          <View style={styles.contactBox}>
            <View style={styles.metaRow}>
              <Phone size={14} color={colors.primary} />
              <Text style={styles.contactText}>{contact.mobile_number || "No phone provided"}</Text>
            </View>
            <Text style={styles.metaText}>{contact.email}</Text>
          </View>
        )}
      </Card>

      {item.is_owner ? (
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
      ) : (
        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>Place Order Request</Text>
          <Text style={styles.helperText}>
            Inventory is reserved only after the seller approves your request.
          </Text>

          <TextField
            label={`Quantity (${item.unit})`}
            value={qty}
            onChangeText={setQty}
            keyboardType="decimal-pad"
            placeholder={`Min ${item.min_order_quantity}`}
          />

          <Text style={styles.label}>Payment method</Text>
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
          <TextField
            label="Notes for seller (optional)"
            value={notes}
            onChangeText={setNotes}
            multiline
            placeholder="Preferred pickup time, packaging..."
          />

          {estTotal > 0 ? (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Estimated total</Text>
              <Text style={styles.totalValue}>{formatINR(estTotal)}</Text>
            </View>
          ) : null}

          <Button
            label="Send order request"
            loading={orderMutation.isPending}
            disabled={!qty.trim() || parsedQty <= 0}
            onPress={() => {
              setError("");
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
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, paddingBottom: 40 },
  card: { marginBottom: spacing.lg },
  topRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  title: { fontSize: 22, fontWeight: "800", color: colors.text },
  seller: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  price: { fontSize: 24, fontWeight: "800", color: colors.primary, marginTop: spacing.md },
  priceUnit: { fontSize: 14, fontWeight: "500", color: colors.textMuted },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: spacing.md },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  metaText: { fontSize: 13, color: colors.textMuted },
  stockRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  stockText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  desc: { fontSize: 13, color: colors.textSecondary, lineHeight: 20, marginTop: spacing.md },
  contactBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    gap: 4,
  },
  contactText: { fontSize: 14, fontWeight: "700", color: colors.primary },
  sectionTitle: { fontSize: 17, fontWeight: "800", color: colors.text },
  helperText: { fontSize: 12, color: colors.textMuted, marginTop: 4, marginBottom: spacing.md },
  label: { fontSize: 12, fontWeight: "600", color: colors.textSecondary, marginBottom: 6 },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginBottom: spacing.sm,
  },
  totalLabel: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  totalValue: { fontSize: 20, fontWeight: "800", color: colors.primary },
});
