import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { listOrders } from "../../src/api";
import {
  Badge,
  Card,
  EmptyState,
  LoadingView,
  ScreenHeader,
  SegmentedControl,
} from "../../src/components/ui";
import { formatDateTime, formatINR, humanize, orderStatusTone } from "../../src/format";
import { spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";

export default function OrdersTab() {
  const { colors } = useTheme();
  const [role, setRole] = useState<"buyer" | "seller">("buyer");
  const ordersQuery = useQuery({
    queryKey: ["orders", role],
    queryFn: () => listOrders(role),
  });

  const orders = ordersQuery.data ?? [];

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
          eyebrow="TRANSACTIONS"
          title="Orders"
          subtitle="Track approvals, fulfillment & UPI payments."
        />

        <View style={{ marginBottom: spacing.lg }}>
          <SegmentedControl
            value={role}
            onChange={setRole}
            options={[
              { value: "buyer", label: "My Orders" },
              { value: "seller", label: "Seller Requests" },
            ]}
          />
        </View>

        {ordersQuery.isLoading ? (
          <LoadingView label="Loading orders..." />
        ) : orders.length === 0 ? (
          <EmptyState
            title={role === "buyer" ? "No orders placed" : "No incoming requests"}
            message={
              role === "buyer"
                ? "Orders you place in the Marketplace will appear here."
                : "Buyer requests on your listings will appear here for approval."
            }
            actionLabel={role === "buyer" ? "Browse market" : undefined}
            onAction={role === "buyer" ? () => router.push("/(tabs)/market") : undefined}
          />
        ) : (
          orders.map((order) => {
            const tone = orderStatusTone(order.status, colors);
            const payTone = orderStatusTone(order.payment_status, colors);
            return (
              <Pressable key={order.id} onPress={() => router.push(`/orders/${order.id}`)} style={{ marginBottom: spacing.sm }}>
                <Card style={{ gap: 8 }}>
                  <View style={styles.topRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text }}>
                        {order.listing_title}
                      </Text>
                      <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
                        {role === "buyer" ? `Seller: ${order.seller_name}` : `Buyer: ${order.buyer_name}`}
                      </Text>
                    </View>
                    <ChevronRight size={18} color={colors.textLight} />
                  </View>

                  <View style={styles.amountRow}>
                    <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textSecondary }}>
                      {order.quantity} {order.listing_unit}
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
                  </View>
                  <Text style={{ fontSize: 11, color: colors.textLight }}>{formatDateTime(order.created_at)}</Text>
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
  topRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  amountRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
});
