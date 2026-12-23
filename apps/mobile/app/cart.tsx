import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Minus, Plus, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { createOrder } from "../src/api";
import { useCart } from "../src/cart-context";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  SegmentedControl,
  SuccessBanner,
  TextField,
} from "../src/components/ui";
import { formatINR } from "../src/format";
import { spacing } from "../src/theme";
import { useTheme } from "../src/theme-context";

export default function CartScreen() {
  const qc = useQueryClient();
  const { colors } = useTheme();
  const { items, subtotal, updateQuantity, removeItem, clearCart } = useCart();
  const [paymentMethod, setPaymentMethod] = useState<"online_upi" | "pay_at_pickup">("online_upi");
  const [deliveryLocation, setDeliveryLocation] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleCheckout() {
    if (!items.length) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      let lastOrderId = "";
      for (const item of items) {
        const order = await createOrder({
          listing: item.listing.id,
          quantity: String(item.quantity),
          payment_method: paymentMethod,
          delivery_location: deliveryLocation.trim(),
          contact_phone: contactPhone.trim(),
          notes: notes.trim(),
        });
        lastOrderId = order.id;
      }
      clearCart();
      void qc.invalidateQueries({ queryKey: ["orders"] });
      setSuccess("Order request(s) placed! Awaiting seller approval.");
      if (items.length === 1 && lastOrderId) {
        router.replace(`/orders/${lastOrderId}`);
      } else {
        router.replace("/(tabs)/orders");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete checkout.");
    } finally {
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
            <TextField
              label="Notes for seller (optional)"
              value={notes}
              onChangeText={setNotes}
              multiline
              placeholder="Preferred pickup date/time, packaging..."
            />

            <View style={[styles.totalRow, { borderTopColor: colors.border }]}>
              <Text style={{ fontSize: 14, fontWeight: "600", color: colors.textSecondary }}>
                Estimated Subtotal
              </Text>
              <Text style={{ fontSize: 21, fontWeight: "800", color: colors.primary }}>
                {formatINR(subtotal)}
              </Text>
            </View>
            <Text style={{ fontSize: 11, color: colors.textMuted, marginBottom: spacing.md }}>
              Advance-payment discounts (when enabled on the server) are applied automatically on order creation.
            </Text>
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
