import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Linking from "expo-linking";
import { useLocalSearchParams } from "expo-router";
import { CheckCircle2, Smartphone } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  confirmPickupPayment,
  createOrderPayment,
  getOrder,
  updateOrderStatus,
} from "../../src/api";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingView,
  SuccessBanner,
  TextField,
} from "../../src/components/ui";
import { formatDateTime, formatINR, humanize, orderStatusTone } from "../../src/format";
import { colors, radius, spacing } from "../../src/theme";

const UPI_APPS = [
  { id: "gpay", label: "Google Pay", scheme: "tez://upi/pay" },
  { id: "phonepe", label: "PhonePe", scheme: "phonepe://pay" },
  { id: "paytm", label: "Paytm", scheme: "paytmmp://pay" },
  { id: "upi", label: "Other UPI App", scheme: "upi://pay" },
];

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const [rejectReason, setRejectReason] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [rzOrderId, setRzOrderId] = useState("");

  const orderQuery = useQuery({
    queryKey: ["order", id],
    queryFn: () => getOrder(id!),
    enabled: Boolean(id),
  });

  const statusMutation = useMutation({
    mutationFn: (payload: { status: string; rejection_reason?: string; note?: string }) =>
      updateOrderStatus(id!, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["order", id] });
      void qc.invalidateQueries({ queryKey: ["orders"] });
      setSuccess("Order status updated.");
      setRejectReason("");
      setError("");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not update order."),
  });

  const pickupPayMutation = useMutation({
    mutationFn: () => confirmPickupPayment(id!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["order", id] });
      void qc.invalidateQueries({ queryKey: ["orders"] });
      setSuccess("Pickup payment confirmed as Paid.");
      setError("");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not confirm payment."),
  });

  const paymentMutation = useMutation({
    mutationFn: () => createOrderPayment(id!),
    onSuccess: (intent) => {
      setRzOrderId(intent.razorpay_order_id);
      setSuccess(
        `Razorpay order ready (${formatINR(intent.final_payable_amount)}). Tap a UPI app below to continue.`,
      );
      setError("");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not start UPI payment."),
  });

  async function openUpiApp(scheme: string, amount: string, title: string) {
    setError("");
    const query = `pn=AgriNest&am=${encodeURIComponent(amount)}&cu=INR&tn=${encodeURIComponent(title.slice(0, 40))}`;
    const url = `${scheme}?${query}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        setError("That UPI app is not installed on this device. Try another option.");
      }
    } catch {
      setError("Unable to open the selected UPI app.");
    }
  }

  if (orderQuery.isLoading) return <LoadingView label="Loading order..." />;
  if (orderQuery.isError || !orderQuery.data) {
    return (
      <View style={styles.container}>
        <ErrorBanner message={orderQuery.error instanceof Error ? orderQuery.error.message : "Order not found."} />
      </View>
    );
  }

  const order = orderQuery.data;
  const tone = orderStatusTone(order.status);
  const payTone = orderStatusTone(order.payment_status);
  const payableAmount = order.final_payable_amount || order.total_price;
  const isBuyer = order.user_role === "buyer";
  const isSeller = order.user_role === "seller";
  const canPayOnline =
    isBuyer &&
    order.payment_method === "online_upi" &&
    order.payment_status !== "paid" &&
    !["rejected", "cancelled"].includes(order.status);
  const canConfirmPickup =
    isSeller &&
    order.payment_method === "pay_at_pickup" &&
    order.payment_status !== "paid" &&
    !["pending", "rejected", "cancelled"].includes(order.status);

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <Card style={styles.card}>
        <Text style={styles.title}>{order.listing_title}</Text>
        <Text style={styles.meta}>
          {isBuyer ? `Seller: ${order.seller_name}` : `Buyer: ${order.buyer_name}`}
        </Text>
        <View style={styles.badges}>
          <Badge label={order.status_label || humanize(order.status)} bg={tone.bg} fg={tone.fg} />
          <Badge
            label={`${order.payment_method_label || humanize(order.payment_method)} • ${order.payment_status_label || humanize(order.payment_status)}`}
            bg={payTone.bg}
            fg={payTone.fg}
          />
        </View>

        <View style={styles.priceBox}>
          <Row label="Quantity" value={`${order.quantity} ${order.listing_unit}`} />
          <Row label="Unit price" value={formatINR(order.unit_price)} />
          <Row label="Subtotal" value={formatINR(order.total_price)} />
          {Number(order.discount_amount) > 0 ? (
            <Row label="Advance UPI discount" value={`-${formatINR(order.discount_amount)}`} />
          ) : null}
          <Row label="Total payable" value={formatINR(payableAmount)} strong />
        </View>

        {order.delivery_location ? <Text style={styles.detailLine}>Delivery: {order.delivery_location}</Text> : null}
        {order.contact_phone ? <Text style={styles.detailLine}>Phone: {order.contact_phone}</Text> : null}
        {order.notes ? <Text style={styles.detailLine}>Notes: {order.notes}</Text> : null}
        {order.rejection_reason ? (
          <View style={styles.rejectBox}>
            <Text style={styles.rejectText}>Rejection reason: {order.rejection_reason}</Text>
          </View>
        ) : null}
      </Card>

      {/* Buyer UPI Payment Section */}
      {canPayOnline ? (
        <Card style={styles.card}>
          <View style={styles.payHeader}>
            <Smartphone size={18} color={colors.primary} />
            <Text style={styles.sectionTitle}>Pay with UPI</Text>
          </View>
          <Text style={styles.helperText}>
            Amount due: {formatINR(payableAmount)}
            {rzOrderId || order.razorpay_order_id ? ` • Ref ${rzOrderId || order.razorpay_order_id}` : ""}
          </Text>

          <Button
            label={rzOrderId || order.razorpay_order_id ? "Refresh payment session" : "Initialize Razorpay payment"}
            variant="secondary"
            loading={paymentMutation.isPending}
            onPress={() => paymentMutation.mutate()}
            style={{ marginBottom: spacing.md }}
          />

          <View style={styles.upiGrid}>
            {UPI_APPS.map((app) => (
              <Pressable
                key={app.id}
                style={({ pressed }) => [styles.upiBtn, pressed && { opacity: 0.75 }]}
                onPress={() => void openUpiApp(app.scheme, payableAmount, order.listing_title)}
              >
                <Text style={styles.upiBtnText}>{app.label}</Text>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}

      {/* Seller Confirm Pickup Payment */}
      {canConfirmPickup ? (
        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>Pay at Pickup</Text>
          <Text style={styles.helperText}>
            Mark this order as Paid once you receive {formatINR(payableAmount)} from the buyer.
          </Text>
          <Button
            label="Confirm pickup payment received"
            loading={pickupPayMutation.isPending}
            onPress={() => pickupPayMutation.mutate()}
          />
        </Card>
      ) : null}

      {/* Status Actions */}
      {order.allowed_next_statuses.length > 0 ? (
        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>Update order status</Text>
          {order.allowed_next_statuses.includes("rejected") ? (
            <TextField
              label="Rejection reason (required if rejecting)"
              value={rejectReason}
              onChangeText={setRejectReason}
              placeholder="Out of stock, quality issue..."
            />
          ) : null}
          <View style={styles.actionsWrap}>
            {order.allowed_next_statuses.map((next) => {
              const isDanger = next === "rejected" || next === "cancelled";
              return (
                <Button
                  key={next}
                  label={next === "accepted" ? "Approve order" : humanize(next)}
                  variant={isDanger ? "danger" : "primary"}
                  compact
                  loading={statusMutation.isPending}
                  onPress={() => {
                    if (next === "rejected" && !rejectReason.trim()) {
                      setError("Please enter a rejection reason before rejecting.");
                      return;
                    }
                    statusMutation.mutate({
                      status: next,
                      rejection_reason: next === "rejected" ? rejectReason.trim() : undefined,
                    });
                  }}
                />
              );
            })}
          </View>
        </Card>
      ) : null}

      {/* History Timeline */}
      <Card style={styles.card}>
        <Text style={styles.sectionTitle}>Order timeline</Text>
        {order.status_history.length === 0 ? (
          <Text style={styles.helperText}>No history entries yet.</Text>
        ) : (
          order.status_history.map((entry) => (
            <View key={entry.id} style={styles.timelineRow}>
              <CheckCircle2 size={16} color={colors.primary} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.timelineTitle}>{entry.to_status_label}</Text>
                {entry.note ? <Text style={styles.timelineNote}>{entry.note}</Text> : null}
                <Text style={styles.timelineMeta}>
                  {entry.changed_by_name} • {formatDateTime(entry.created_at)}
                </Text>
              </View>
            </View>
          ))
        )}
      </Card>
    </ScrollView>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.priceRow}>
      <Text style={[styles.priceLabel, strong && { fontWeight: "700", color: colors.text }]}>{label}</Text>
      <Text style={[styles.priceValue, strong && { fontSize: 17, fontWeight: "800", color: colors.primary }]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, paddingBottom: 40 },
  card: { marginBottom: spacing.lg },
  title: { fontSize: 21, fontWeight: "800", color: colors.text },
  meta: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: spacing.md },
  priceBox: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
    gap: 6,
  },
  priceRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  priceLabel: { fontSize: 13, color: colors.textMuted },
  priceValue: { fontSize: 14, fontWeight: "600", color: colors.text },
  detailLine: { fontSize: 13, color: colors.textSecondary, marginTop: 8 },
  rejectBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.dangerSoft,
  },
  rejectText: { fontSize: 13, color: colors.danger, fontWeight: "600" },
  payHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.text, marginBottom: 6 },
  helperText: { fontSize: 12, color: colors.textMuted, marginBottom: spacing.md },
  upiGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  upiBtn: {
    width: "48%",
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
  },
  upiBtnText: { fontSize: 13, fontWeight: "700", color: colors.primaryDark },
  actionsWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  timelineRow: {
    flexDirection: "row",
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  timelineTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
  timelineNote: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  timelineMeta: { fontSize: 11, color: colors.textLight, marginTop: 2 },
});
