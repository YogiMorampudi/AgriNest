import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Minus, Plus, Trash2 } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { createOrder, getMarketplacePaymentConfig } from "../src/api";
import { useAuth } from "../src/auth-context";
import { useCart } from "../src/cart-context";
import {
  Button,
  Card,
  ChipRow,
  EmptyState,
  ErrorBanner,
  SegmentedControl,
  SuccessBanner,
  TextField,
} from "../src/components/ui";
import { PICKUP_TIME_SLOTS, dateOffsetISO, formatINR, todayISO } from "../src/format";
import { spacing } from "../src/theme";
import { useTheme } from "../src/theme-context";

export default function CartScreen() {
  const qc = useQueryClient();
  const { colors } = useTheme();
  const { profile } = useAuth();
  const { items, subtotal, updateQuantity, removeItem } = useCart();
  const [paymentMethod, setPaymentMethod] = useState<"online_upi" | "pay_at_pickup">("online_upi");
  const [deliveryLocation, setDeliveryLocation] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [pickupDate, setPickupDate] = useState("");
  const [pickupTimeSlot, setPickupTimeSlot] = useState("09:00 AM - 12:00 PM");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const submittingRef = useRef(false);
  const batchKeyRef = useRef(`cart-${Date.now()}`);

  const paymentConfigQuery = useQuery({
    queryKey: ["marketplace-payment-config"],
    queryFn: getMarketplacePaymentConfig,
  });

  useEffect(() => {
    if (!contactPhone && profile?.mobile_number) {
      setContactPhone(profile.mobile_number);
    }
  }, [contactPhone, profile?.mobile_number]);

  const paymentConfig = paymentConfigQuery.data;
  const discountPct =
    paymentMethod === "online_upi" ? Number(paymentConfig?.advance_discount_percent ?? 0) : 0;
  const discountAmt = discountPct > 0 ? (subtotal * discountPct) / 100 : 0;
  const payableTotal = Math.max(0, subtotal - discountAmt);

  const quickDateChoices = [
    { value: "", label: "No date" },
    { value: dateOffsetISO(0), label: "Today" },
    { value: dateOffsetISO(1), label: "Tomorrow" },
    { value: dateOffsetISO(2), label: "+2 Days" },
    { value: dateOffsetISO(3), label: "+3 Days" },
  ];

  async function handleCheckout() {
    if (!items.length || submittingRef.current) return;
    if (pickupDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(pickupDate.trim())) {
      setError("Enter pickup date in YYYY-MM-DD format (e.g. 2026-12-26).");
      return;
    }
    submittingRef.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    const snapshot = [...items];
    let placedCount = 0;
    try {
      let lastOrderId = "";
      for (const item of snapshot) {
        const idemKey = `${batchKeyRef.current}-${item.listing.id}`;
        const order = await createOrder(
          {
            listing: item.listing.id,
            quantity: String(item.quantity),
            payment_method: paymentMethod,
            delivery_location: deliveryLocation.trim(),
            contact_phone: contactPhone.trim(),
            notes: notes.trim(),
            ...(pickupDate.trim()
              ? { pickup_date: pickupDate.trim(), pickup_time_slot: pickupTimeSlot }
              : {}),
          },
          idemKey,
        );
        removeItem(item.listing.id);
        placedCount += 1;
        lastOrderId = order.id;
      }
      batchKeyRef.current = `cart-${Date.now()}`;
      void qc.invalidateQueries({ queryKey: ["orders"] });
      void qc.invalidateQueries({ queryKey: ["listings"] });
      void qc.invalidateQueries({ queryKey: ["notifications-feed"] });
      setSuccess("Order request(s) placed! Awaiting seller approval.");
      if (snapshot.length === 1 && lastOrderId) {
        router.replace(`/orders/${lastOrderId}`);
      } else {
        router.replace("/(tabs)/orders");
      }
    } catch (err) {
      if (placedCount > 0) {
        void qc.invalidateQueries({ queryKey: ["orders"] });
        void qc.invalidateQueries({ queryKey: ["listings"] });
      }
      setError(
        err instanceof Error
          ? `${err.message}${placedCount > 0 ? ` (${placedCount} earlier item(s) were placed and removed from cart.)` : ""}`
          : "Could not complete checkout.",
      );
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40, flexGrow: 1, backgroundColor: colors.bg }}
      keyboardShouldPersistTaps="handled"
    >
      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      {items.length === 0 ? (
        <EmptyState
          title="Your cart is empty"
          message="Add produce from the Marketplace to place single or multi-item order requests."
          actionLabel="Browse Marketplace"
          onAction={() => router.replace("/(tabs)/market")}
        />
      ) : (
        <>
          {items.map((item) => (
            <Card key={item.listing.id} style={{ marginBottom: spacing.sm, gap: 8 }}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>
                    {item.listing.title}
                  </Text>
                  <Text style={{ fontSize: 12, color: colors.textMuted }}>
                    {formatINR(item.listing.price_per_unit)} / {item.listing.unit}
                  </Text>
                </View>
                <Pressable onPress={() => removeItem(item.listing.id)} hitSlop={8}>
                  <Trash2 size={18} color={colors.danger} />
                </Pressable>
              </View>
              <View style={styles.rowBetween}>
                <View style={styles.qtyWrap}>
                  <Pressable
                    onPress={() => updateQuantity(item.listing.id, item.quantity - 1)}
                    style={[styles.qtyBtn, { backgroundColor: colors.primarySoft }]}
                  >
                    <Minus size={15} color={colors.primary} />
                  </Pressable>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text, minWidth: 50, textAlign: "center" }}>
                    {item.quantity} {item.listing.unit}
                  </Text>
                  <Pressable
                    onPress={() => updateQuantity(item.listing.id, item.quantity + 1)}
                    style={[styles.qtyBtn, { backgroundColor: colors.primarySoft }]}
                  >
                    <Plus size={15} color={colors.primary} />
                  </Pressable>
                </View>
                <Text style={{ fontSize: 16, fontWeight: "800", color: colors.primary }}>
                  {formatINR(item.quantity * Number(item.listing.price_per_unit))}
                </Text>
              </View>
            </Card>
          ))}

          <Card style={{ marginTop: spacing.md, marginBottom: spacing.lg }}>
            <Text style={{ fontSize: 15, fontWeight: "800", color: colors.text, marginBottom: spacing.md }}>
              Checkout Details
            </Text>
            <Text style={{ fontSize: 12, fontWeight: "600", color: colors.textSecondary, marginBottom: 6 }}>
              Payment Method
            </Text>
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
              label="Delivery / pickup location"
              value={deliveryLocation}
              onChangeText={setDeliveryLocation}
              placeholder="Address or mandi pickup point"
            />
            <TextField
              label="Contact phone"
              value={contactPhone}
              onChangeText={setContactPhone}
              keyboardType="phone-pad"
              placeholder="+91 98765 43210"
            />
            <Text style={{ fontSize: 12, fontWeight: "600", color: colors.textSecondary, marginBottom: 6 }}>
              Quick Pickup Date
            </Text>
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
                <Text style={{ fontSize: 12, fontWeight: "600", color: colors.textSecondary, marginBottom: 6 }}>
                  Pickup time slot
                </Text>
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
              placeholder="Preferred pickup date/time, packaging..."
            />

            <View style={[styles.totalRow, { borderTopColor: colors.border }]}>
              <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textMuted }}>
                Subtotal
              </Text>
              <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>
                {formatINR(subtotal)}
              </Text>
            </View>
            {discountAmt > 0 ? (
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
                <Text style={{ fontSize: 13, color: colors.success, fontWeight: "600" }}>
                  Advance UPI Discount ({discountPct}%)
                </Text>
                <Text style={{ fontSize: 14, color: colors.success, fontWeight: "700" }}>
                  -{formatINR(discountAmt)}
                </Text>
              </View>
            ) : null}
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: colors.textSecondary }}>
                Estimated Payable
              </Text>
              <Text style={{ fontSize: 21, fontWeight: "800", color: colors.primary }}>
                {formatINR(payableTotal)}
              </Text>
            </View>
            {paymentMethod === "online_upi" && paymentConfig && !paymentConfig.online_upi_enabled ? (
              <Text style={{ fontSize: 11, color: colors.warning, fontWeight: "600", marginBottom: spacing.md }}>
                Note: Server Razorpay UPI keys are not configured yet — select Pay at Pickup or configure Razorpay before online checkout.
              </Text>
            ) : (
              <Text style={{ fontSize: 11, color: colors.textMuted, marginBottom: spacing.md }}>
                {discountPct > 0
                  ? `${discountPct}% advance-payment discount applies automatically for Online / UPI orders.`
                  : "Advance-payment discounts (when enabled on the server) apply automatically on order creation."}
              </Text>
            )}
            <Button
              label={`Place ${items.length} Order Request${items.length > 1 ? "s" : ""}`}
              loading={busy}
              onPress={() => void handleCheckout()}
            />
          </Card>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  qtyWrap: { flexDirection: "row", alignItems: "center", gap: 6 },
  qtyBtn: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: spacing.md,
    borderTopWidth: 1,
    marginBottom: 6,
  },
});
