import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { ChevronRight, CreditCard, Search, X } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { listOrders } from "../../src/api";
import {
  Badge,
  Card,
  ChipRow,
  EmptyState,
  LoadingView,
  ScreenHeader,
  SegmentedControl,
} from "../../src/components/ui";
import { formatDateTime, formatINR, humanize, orderStatusTone } from "../../src/format";
import { radius, spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";

type OrdersTabMode = "buyer" | "seller" | "payments";

const STATUS_FILTERS = [
  { value: "", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "active", label: "Active" },
  { value: "ready", label: "Ready" },
  { value: "delivered", label: "Delivered" },
  { value: "closed", label: "Rejected / Cancelled" },
];

export default function OrdersTab() {
  const { colors } = useTheme();
  const [mode, setMode] = useState<OrdersTabMode>("buyer");
  const [statusFilter, setStatusFilter] = useState("");
  const [payFilter, setPayFilter] = useState("");
  const [search, setSearch] = useState("");

  const ordersQuery = useQuery({
    queryKey: ["orders", mode === "payments" ? "all" : mode],
    queryFn: () => listOrders(mode === "payments" ? undefined : mode),
  });

  const allOrders = useMemo(() => ordersQuery.data ?? [], [ordersQuery.data]);

  const sellerSummary = useMemo(() => {
    const paidRevenue = allOrders
      .filter((o) => o.payment_status === "paid")
      .reduce((s, o) => s + Number(o.final_payable_amount || o.total_price || 0), 0);
    const pendingReceivables = allOrders
      .filter((o) => o.payment_status !== "paid" && o.payment_status !== "refunded" && !["rejected", "cancelled"].includes(o.status))
      .reduce((s, o) => s + Number(o.final_payable_amount || o.total_price || 0), 0);
    const pendingApprovals = allOrders.filter((o) => o.status === "pending").length;
    const refunded = allOrders
      .filter((o) => o.payment_status === "refunded")
      .reduce((s, o) => s + Number(o.refund_amount || o.final_payable_amount || 0), 0);
    return { paidRevenue, pendingReceivables, pendingApprovals, refunded };
  }, [allOrders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allOrders.filter((order) => {
      if (q) {
        const hay = `${order.listing_title} ${order.buyer_name} ${order.seller_name} ${order.razorpay_order_id} ${order.razorpay_payment_id} ${order.refund_id ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (mode === "payments") {
        if (payFilter && order.payment_status !== payFilter) return false;
        return true;
      }
      if (!statusFilter) return true;
      if (statusFilter === "active") {
        return ["accepted", "processing", "shipped"].includes(order.status);
      }
      if (statusFilter === "closed") {
        return ["rejected", "cancelled"].includes(order.status);
      }
      return order.status === statusFilter;
    });
  }, [allOrders, mode, payFilter, search, statusFilter]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={ordersQuery.isRefetching}
            onRefresh={() => void ordersQuery.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        <ScreenHeader
          eyebrow="TRANSACTIONS & SALES"
          title="Orders"
          subtitle="Approvals, pickup OTPs, sales & payment history."
        />

        <View style={{ marginBottom: spacing.md }}>
          <SegmentedControl
            value={mode}
            onChange={setMode}
            options={[
              { value: "buyer", label: "My Orders" },
              { value: "seller", label: "Seller Sales" },
              { value: "payments", label: "Payments" },
            ]}
          />
        </View>

        {mode === "seller" && allOrders.length > 0 ? (
          <View style={styles.kpiRow}>
            <Card style={styles.kpiTile}>
              <Text style={{ fontSize: 15, fontWeight: "800", color: colors.success }}>
                {formatINR(sellerSummary.paidRevenue)}
              </Text>
              <Text style={{ fontSize: 11, color: colors.textMuted }}>Paid Sales</Text>
            </Card>
            <Card style={styles.kpiTile}>
              <Text style={{ fontSize: 15, fontWeight: "800", color: colors.warning }}>
                {formatINR(sellerSummary.pendingReceivables)}
              </Text>
              <Text style={{ fontSize: 11, color: colors.textMuted }}>Receivable</Text>
            </Card>
            <Card style={styles.kpiTile}>
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: "800",
                  color: sellerSummary.pendingApprovals > 0 ? colors.danger : colors.primary,
                }}
              >
                {sellerSummary.pendingApprovals}
              </Text>
              <Text style={{ fontSize: 11, color: colors.textMuted }}>To Approve</Text>
            </Card>
          </View>
        ) : null}

        <View
          style={[
            styles.searchWrap,
            { backgroundColor: colors.card, borderColor: colors.borderStrong, marginBottom: spacing.sm },
          ]}
        >
          <Search size={16} color={colors.textLight} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search item, buyer, seller, or payment ref..."
            placeholderTextColor={colors.textLight}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {search ? (
            <Pressable onPress={() => setSearch("")}>
              <X size={15} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <View style={{ marginBottom: spacing.lg }}>
          {mode === "payments" ? (
            <ChipRow
              value={payFilter}
              onChange={setPayFilter}
              options={[
                { value: "", label: "All Payments" },
                { value: "paid", label: "Paid" },
                { value: "pending", label: "Pending" },
                { value: "failed", label: "Failed" },
                { value: "refunded", label: "Refunded" },
              ]}
            />
          ) : (
            <ChipRow value={statusFilter} onChange={setStatusFilter} options={STATUS_FILTERS} />
          )}
        </View>

        {ordersQuery.isLoading ? (
          <LoadingView label="Loading orders..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={
              mode === "payments"
                ? "No payment transactions"
                : mode === "buyer"
                  ? "No matching orders"
                  : "No matching sales requests"
            }
            message={
              mode === "buyer"
                ? "Orders you place in the Marketplace will appear here."
                : mode === "seller"
                  ? "Buyer requests on your listings will appear here for approval."
                  : "Payment records across your orders and sales appear here."
            }
            actionLabel={mode === "buyer" ? "Browse market" : undefined}
            onAction={mode === "buyer" ? () => router.push("/(tabs)/market") : undefined}
          />
        ) : (
          filtered.map((order) => {
            const tone = orderStatusTone(order.status, colors);
            const payTone = orderStatusTone(order.payment_status, colors);
            const isSellerRow = order.user_role === "seller";
            return (
              <Pressable key={order.id} onPress={() => router.push(`/orders/${order.id}`)} style={{ marginBottom: spacing.sm }}>
                <Card style={{ gap: 8 }}>
                  <View style={styles.topRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text }}>
                        {order.listing_title}
                      </Text>
                      <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
                        {mode === "payments"
                          ? `${isSellerRow ? "Sale from" : "Paid to"}: ${isSellerRow ? order.buyer_name : order.seller_name}`
                          : mode === "buyer"
                            ? `Seller: ${order.seller_name}`
                            : `Buyer: ${order.buyer_name}`}
                      </Text>
                    </View>
                    <ChevronRight size={18} color={colors.textLight} />
                  </View>

                  <View style={styles.amountRow}>
                    <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textSecondary }}>
                      {order.quantity} {order.listing_unit}
                      {Number(order.discount_amount) > 0 ? ` • Saved ${formatINR(order.discount_amount)}` : ""}
                    </Text>
                    <Text style={{ fontSize: 17, fontWeight: "800", color: colors.primary }}>
                      {formatINR(order.final_payable_amount || order.total_price)}
                    </Text>
                  </View>

                  <View style={styles.tagRow}>
                    <Badge label={order.status_label || humanize(order.status)} bg={tone.bg} fg={tone.fg} />
                    <Badge
                      label={`${order.payment_method === "pay_at_pickup" ? "Pickup" : "UPI"} • ${order.payment_status_label || humanize(order.payment_status)}`}
                      bg={payTone.bg}
                      fg={payTone.fg}
                    />
                    {isSellerRow && order.status === "pending" ? (
                      <Badge label="Needs Approval" bg={colors.dangerSoft} fg={colors.danger} />
                    ) : null}
                    {isSellerRow && order.has_pickup_otp ? (
                      <Badge label="OTP Ready" bg={colors.infoSoft} fg={colors.info} />
                    ) : null}
                  </View>

                  {mode === "payments" ? (
                    <View style={styles.payMetaRow}>
                      <CreditCard size={12} color={colors.textLight} />
                      <Text style={{ fontSize: 11, color: colors.textMuted, flex: 1 }}>
                        {order.paid_at
                          ? `Paid ${formatDateTime(order.paid_at)}${order.razorpay_payment_id ? ` • ${order.razorpay_payment_id}` : ""}`
                          : order.refunded_at
                            ? `Refunded ${formatINR(order.refund_amount)} • ${order.refund_id}`
                            : order.payment_failure_reason
                              ? `Failed: ${order.payment_failure_reason}`
                              : `Created ${formatDateTime(order.created_at)}`}
                      </Text>
                    </View>
                  ) : (
                    <Text style={{ fontSize: 11, color: colors.textLight }}>{formatDateTime(order.created_at)}</Text>
                  )}
                </Card>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.lg, paddingBottom: 32 },
  kpiRow: { flexDirection: "row", gap: spacing.xs, marginBottom: spacing.md },
  kpiTile: { flex: 1, padding: spacing.sm, alignItems: "center" },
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
  topRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  amountRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  payMetaRow: { flexDirection: "row", alignItems: "center", gap: 5 },
});
