import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  BarChart3,
  Bell,
  ChevronRight,
  MessageSquare,
  Moon,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sprout,
  Sun,
} from "lucide-react-native";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  getFarmSummary,
  getInventoryReport,
  listNotificationsFeed,
  listOrders,
} from "../../src/api";
import { useAuth } from "../../src/auth-context";
import { useCart } from "../../src/cart-context";
import { Badge, BrandMark, Card, ScreenHeader } from "../../src/components/ui";
import { formatDate, formatINR, humanize, orderStatusTone } from "../../src/format";
import { radius, spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";

export default function HomeTab() {
  const { profile } = useAuth();
  const { count: cartCount } = useCart();
  const { colors, isDark, toggleTheme } = useTheme();

  const summaryQuery = useQuery({ queryKey: ["farm-summary"], queryFn: getFarmSummary });
  const ordersQuery = useQuery({ queryKey: ["orders"], queryFn: () => listOrders() });
  const invReportQuery = useQuery({
    queryKey: ["inventory-report"],
    queryFn: () => getInventoryReport(),
  });
  const notifQuery = useQuery({
    queryKey: ["notifications-feed"],
    queryFn: listNotificationsFeed,
  });

  const summary = summaryQuery.data;
  const orders = ordersQuery.data ?? [];
  const invReport = invReportQuery.data;
  const unreadCount = notifQuery.data?.unread_count ?? 0;
  const activeOrders = orders.filter(
    (o) => !["delivered", "rejected", "cancelled"].includes(o.status),
  );
  const pendingSellerApprovals = orders.filter(
    (o) => o.user_role === "seller" && o.status === "pending",
  ).length;
  const lowStockCount = invReport?.low_stock_count ?? 0;
  const expiryAlerts = (invReport?.expired_count ?? 0) + (invReport?.expiring_soon_count ?? 0);

  const refreshing =
    summaryQuery.isRefetching ||
    ordersQuery.isRefetching ||
    invReportQuery.isRefetching ||
    notifQuery.isRefetching;

  function onRefresh() {
    void summaryQuery.refetch();
    void ordersQuery.refetch();
    void invReportQuery.refetch();
    void notifQuery.refetch();
  }

  const firstName = profile?.full_name?.split(" ")[0] || "Farmer";
  const maxTrend = Math.max(
    1,
    ...(summary?.monthly_activity_trend ?? []).map((t) => t.activities || 0),
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
      >
        <View style={styles.topRow}>
          <BrandMark size="sm" />
          <View style={styles.iconActions}>
            <Pressable
              onPress={toggleTheme}
              style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
              accessibilityLabel="Toggle dark theme"
            >
              {isDark ? <Sun size={18} color={colors.primary} /> : <Moon size={18} color={colors.text} />}
            </Pressable>
            <Pressable
              onPress={() => router.push("/cart")}
              style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
              accessibilityLabel="Open cart"
            >
              <ShoppingCart size={18} color={colors.text} />
              {cartCount > 0 ? (
                <View style={[styles.dot, { backgroundColor: colors.primary }]}>
                  <Text style={styles.dotText}>{cartCount}</Text>
                </View>
              ) : null}
            </Pressable>
            <Pressable
              onPress={() => router.push("/notifications")}
              style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
              accessibilityLabel="Open notifications"
            >
              <Bell size={18} color={colors.text} />
              {unreadCount > 0 ? (
                <View style={[styles.dot, { backgroundColor: colors.danger }]}>
                  <Text style={styles.dotText}>{unreadCount > 9 ? "9+" : unreadCount}</Text>
                </View>
              ) : null}
            </Pressable>
          </View>
        </View>

        <ScreenHeader
          eyebrow="LIVE WORKSPACE"
          title={`Hello, ${firstName}`}
          subtitle={summary?.primary_farm_name ? `Primary: ${summary.primary_farm_name}` : profile?.email ?? ""}
        />

        <View style={styles.kpiGrid}>
          <Card style={styles.kpiCard}>
            <Text style={[styles.kpiValue, { color: colors.primary }]}>{summary?.farm_count ?? 0}</Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>
              Farms ({summary?.total_acres ?? "0"} ac)
            </Text>
          </Card>
          <Card style={styles.kpiCard}>
            <Text style={[styles.kpiValue, { color: colors.primary }]}>{summary?.active_crop_count ?? 0}</Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>
              Active Crops ({summary?.crop_count ?? 0} total)
            </Text>
          </Card>
          <Card style={styles.kpiCard}>
            <Text style={[styles.kpiValue, { color: colors.primary }]}>{activeOrders.length}</Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>
              Active Orders{pendingSellerApprovals > 0 ? ` (${pendingSellerApprovals} to review)` : ""}
            </Text>
          </Card>
          <Card style={styles.kpiCard}>
            <Text
              style={[
                styles.kpiValue,
                { color: lowStockCount + expiryAlerts > 0 ? colors.warning : colors.primary },
              ]}
            >
              {lowStockCount + expiryAlerts}
            </Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>
              Stock &amp; Expiry Alerts
            </Text>
          </Card>
        </View>

        {/* Quick Actions */}
        <View style={styles.quickRow}>
          <Pressable
            style={[styles.quickBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => router.push("/(tabs)/farms")}
          >
            <View style={[styles.quickIcon, { backgroundColor: colors.primarySoft }]}>
              <Sprout size={18} color={colors.primary} />
            </View>
            <Text style={[styles.quickLabel, { color: colors.text }]}>Operations</Text>
          </Pressable>
          <Pressable
            style={[styles.quickBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => router.push("/(tabs)/market")}
          >
            <View style={[styles.quickIcon, { backgroundColor: colors.primarySoft }]}>
              <ShoppingBag size={18} color={colors.primary} />
            </View>
            <Text style={[styles.quickLabel, { color: colors.text }]}>Market</Text>
          </Pressable>
          <Pressable
            style={[styles.quickBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => router.push("/enquiries")}
          >
            <View style={[styles.quickIcon, { backgroundColor: colors.primarySoft }]}>
              <MessageSquare size={18} color={colors.primary} />
            </View>
            <Text style={[styles.quickLabel, { color: colors.text }]}>Enquiries</Text>
          </Pressable>
          <Pressable
            style={[styles.quickBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => router.push("/reports")}
          >
            <View style={[styles.quickIcon, { backgroundColor: colors.primarySoft }]}>
              <BarChart3 size={18} color={colors.primary} />
            </View>
            <Text style={[styles.quickLabel, { color: colors.text }]}>Reports</Text>
          </Pressable>
        </View>

        {profile?.role === "super_admin" ? (
          <Pressable onPress={() => router.push("/admin")} style={{ marginBottom: spacing.lg }}>
            <Card style={[styles.rowCard, { borderColor: colors.primaryBorder }]}>
              <ShieldCheck size={18} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Admin &amp; Moderation</Text>
                <Text style={[styles.rowMeta, { color: colors.textMuted }]}>
                  Review listing reports, user accounts, and platform GMV
                </Text>
              </View>
              <ChevronRight size={16} color={colors.textLight} />
            </Card>
          </Pressable>
        ) : null}

        {/* 6-Month Activity Trend (real backend data) */}
        {summary && summary.monthly_activity_trend.length > 0 ? (
          <Card style={{ marginBottom: spacing.lg }}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
                6-Month Activity Trend
              </Text>
              {summary.total_activity_cost ? (
                <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary }}>
                  Cost: {formatINR(summary.total_activity_cost)}
                </Text>
              ) : null}
            </View>
            <View style={styles.chartRow}>
              {summary.monthly_activity_trend.map((m) => {
                const heightPct = Math.max(8, Math.round((m.activities / maxTrend) * 100));
                return (
                  <View key={m.label} style={styles.barCol}>
                    <Text style={[styles.barVal, { color: colors.textMuted }]}>{m.activities}</Text>
                    <View style={[styles.barTrack, { backgroundColor: colors.bgSubtle }]}>
                      <View
                        style={[
                          styles.barFill,
                          { height: `${heightPct}%`, backgroundColor: colors.primary },
                        ]}
                      />
                    </View>
                    <Text style={[styles.barLabel, { color: colors.textMuted }]}>{m.label}</Text>
                  </View>
                );
              })}
            </View>
          </Card>
        ) : null}

        {/* Upcoming Harvests */}
        {summary && summary.upcoming_harvests.length > 0 ? (
          <View style={{ marginBottom: spacing.lg }}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Upcoming Harvests</Text>
            {summary.upcoming_harvests.slice(0, 3).map((crop) => (
              <Pressable
                key={crop.id}
                onPress={() => router.push(`/crops/${crop.id}`)}
                style={{ marginBottom: spacing.sm }}
              >
                <Card style={styles.rowCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: colors.text }]}>{crop.name}</Text>
                    <Text style={[styles.rowMeta, { color: colors.textMuted }]}>
                      {crop.farm_name} • {crop.area_acres} ac • {crop.growth_stage_label}
                    </Text>
                  </View>
                  <Badge
                    label={formatDate(crop.expected_harvest_on)}
                    bg={colors.warningSoft}
                    fg={colors.warning}
                  />
                </Card>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* Recent Activity */}
        {summary && summary.recent_activities.length > 0 ? (
          <View style={{ marginBottom: spacing.lg }}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
                Recent Operations
              </Text>
              <Pressable onPress={() => router.push("/(tabs)/farms")}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary }}>Open Operations</Text>
              </Pressable>
            </View>
            {summary.recent_activities.slice(0, 3).map((act) => (
              <Card key={act.id} style={[styles.rowCard, { marginBottom: spacing.sm }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>{act.title}</Text>
                  <Text style={[styles.rowMeta, { color: colors.textMuted }]}>
                    {act.farm_name}
                    {act.crop_name ? ` • ${act.crop_name}` : ""} • {formatDate(act.performed_on)}
                  </Text>
                </View>
                <Badge label={act.activity_type_label} bg={colors.primarySoft} fg={colors.primary} />
              </Card>
            ))}
          </View>
        ) : null}

        {/* Recent Orders */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>Recent Orders</Text>
          <Pressable onPress={() => router.push("/(tabs)/orders")}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary }}>View all</Text>
          </Pressable>
        </View>
        {orders.length === 0 ? (
          <Card>
            <Text style={{ fontSize: 13, color: colors.textMuted }}>
              No orders yet. Browse the Marketplace to place your first order.
            </Text>
          </Card>
        ) : (
          orders.slice(0, 3).map((order) => {
            const tone = orderStatusTone(order.status, colors);
            return (
              <Pressable
                key={order.id}
                onPress={() => router.push(`/orders/${order.id}`)}
                style={{ marginBottom: spacing.sm }}
              >
                <Card style={styles.rowCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: colors.text }]}>{order.listing_title}</Text>
                    <Text style={[styles.rowMeta, { color: colors.textMuted }]}>
                      {order.quantity} {order.listing_unit} •{" "}
                      {formatINR(order.final_payable_amount || order.total_price)}
                    </Text>
                  </View>
                  <Badge label={order.status_label || humanize(order.status)} bg={tone.bg} fg={tone.fg} />
                  <ChevronRight size={16} color={colors.textLight} />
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
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.lg,
  },
  iconActions: { flexDirection: "row", gap: 8 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  dotText: { color: "#fff", fontSize: 10, fontWeight: "700" },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.lg },
  kpiCard: { width: "48%", paddingVertical: spacing.md },
  kpiValue: { fontSize: 25, fontWeight: "800" },
  kpiLabel: { fontSize: 12, marginTop: 2, fontWeight: "600" },
  quickRow: { flexDirection: "row", gap: spacing.xs, marginBottom: spacing.lg },
  quickBtn: {
    flex: 1,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingVertical: spacing.md,
    paddingHorizontal: 4,
    alignItems: "center",
    gap: 6,
  },
  quickIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  quickLabel: { fontSize: 11, fontWeight: "700" },
  chartRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    height: 100,
    alignItems: "flex-end",
    marginTop: spacing.sm,
  },
  barCol: { flex: 1, alignItems: "center", gap: 4 },
  barVal: { fontSize: 10, fontWeight: "600" },
  barTrack: { width: 16, height: 64, borderRadius: 6, justifyContent: "flex-end", overflow: "hidden" },
  barFill: { width: "100%", borderRadius: 6 },
  barLabel: { fontSize: 10, fontWeight: "600" },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.sm,
  },
  sectionTitle: { fontSize: 15, fontWeight: "700", marginBottom: spacing.sm },
  rowCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  rowTitle: { fontSize: 14, fontWeight: "700" },
  rowMeta: { fontSize: 12, marginTop: 2 },
});
