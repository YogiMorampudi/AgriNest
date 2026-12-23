import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Bell, ChevronRight, ClipboardList, ShoppingBag, Sprout } from "lucide-react-native";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { listCrops, listFarms, listNotifications, listOrders } from "../../src/api";
import { useAuth } from "../../src/auth-context";
import { Badge, BrandMark, Card, ScreenHeader } from "../../src/components/ui";
import { formatDateTime, formatINR, humanize, orderStatusTone } from "../../src/format";
import { colors, radius, spacing } from "../../src/theme";

export default function HomeTab() {
  const { profile } = useAuth();
  const farmsQuery = useQuery({ queryKey: ["farms"], queryFn: listFarms });
  const cropsQuery = useQuery({ queryKey: ["crops"], queryFn: () => listCrops() });
  const ordersQuery = useQuery({ queryKey: ["orders"], queryFn: () => listOrders() });
  const notifQuery = useQuery({ queryKey: ["notifications"], queryFn: listNotifications });

  const farms = farmsQuery.data ?? [];
  const crops = cropsQuery.data ?? [];
  const orders = ordersQuery.data ?? [];
  const notifications = notifQuery.data ?? [];
  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const activeOrders = orders.filter(
    (o) => !["delivered", "rejected", "cancelled"].includes(o.status),
  );
  const refreshing =
    farmsQuery.isRefetching || cropsQuery.isRefetching || ordersQuery.isRefetching || notifQuery.isRefetching;

  function onRefresh() {
    void farmsQuery.refetch();
    void cropsQuery.refetch();
    void ordersQuery.refetch();
    void notifQuery.refetch();
  }

  const firstName = profile?.full_name?.split(" ")[0] || "Farmer";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View style={styles.topRow}>
          <BrandMark size="sm" />
          <Pressable
            onPress={() => router.push("/(tabs)/profile")}
            style={styles.bellBtn}
          >
            <Bell size={18} color={colors.text} />
            {unreadCount > 0 ? (
              <View style={styles.bellDot}>
                <Text style={styles.bellDotText}>{unreadCount > 9 ? "9+" : unreadCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        <ScreenHeader
          eyebrow="YOUR FARM WORKSPACE"
          title={`Hello, ${firstName}`}
          subtitle={profile?.email ?? ""}
        />

        <View style={styles.kpiGrid}>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiValue}>{farms.length}</Text>
            <Text style={styles.kpiLabel}>Farms</Text>
          </Card>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiValue}>{crops.length}</Text>
            <Text style={styles.kpiLabel}>Crops</Text>
          </Card>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiValue}>{activeOrders.length}</Text>
            <Text style={styles.kpiLabel}>Active Orders</Text>
          </Card>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiValue}>{unreadCount}</Text>
            <Text style={styles.kpiLabel}>Alerts</Text>
          </Card>
        </View>

        <Text style={styles.sectionTitle}>Quick actions</Text>
        <View style={styles.quickRow}>
          <Pressable style={styles.quickBtn} onPress={() => router.push("/(tabs)/farms")}>
            <View style={styles.quickIcon}><Sprout size={18} color={colors.primary} /></View>
            <Text style={styles.quickLabel}>Farms & Crops</Text>
          </Pressable>
          <Pressable style={styles.quickBtn} onPress={() => router.push("/(tabs)/market")}>
            <View style={styles.quickIcon}><ShoppingBag size={18} color={colors.primary} /></View>
            <Text style={styles.quickLabel}>Marketplace</Text>
          </Pressable>
          <Pressable style={styles.quickBtn} onPress={() => router.push("/(tabs)/orders")}>
            <View style={styles.quickIcon}><ClipboardList size={18} color={colors.primary} /></View>
            <Text style={styles.quickLabel}>My Orders</Text>
          </Pressable>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent orders</Text>
          <Pressable onPress={() => router.push("/(tabs)/orders")}>
            <Text style={styles.seeAll}>View all</Text>
          </Pressable>
        </View>

        {orders.length === 0 ? (
          <Card>
            <Text style={styles.emptyText}>No orders yet. Browse the Marketplace to place your first order.</Text>
          </Card>
        ) : (
          orders.slice(0, 3).map((order) => {
            const tone = orderStatusTone(order.status);
            return (
              <Pressable
                key={order.id}
                onPress={() => router.push(`/orders/${order.id}`)}
                style={{ marginBottom: spacing.sm }}
              >
                <Card style={styles.rowCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{order.listing_title}</Text>
                    <Text style={styles.rowMeta}>
                      {order.quantity} {order.listing_unit} • {formatINR(order.final_payable_amount || order.total_price)}
                    </Text>
                  </View>
                  <Badge label={order.status_label || humanize(order.status)} bg={tone.bg} fg={tone.fg} />
                  <ChevronRight size={16} color={colors.textLight} />
                </Card>
              </Pressable>
            );
          })
        )}

        <View style={[styles.sectionHeader, { marginTop: spacing.lg }]}>
          <Text style={styles.sectionTitle}>Notifications</Text>
          <Pressable onPress={() => router.push("/(tabs)/profile")}>
            <Text style={styles.seeAll}>Manage</Text>
          </Pressable>
        </View>

        {notifications.length === 0 ? (
          <Card>
            <Text style={styles.emptyText}>You are all caught up.</Text>
          </Card>
        ) : (
          notifications.slice(0, 3).map((item) => (
            <Card key={item.id} style={[styles.notifCard, !item.is_read && styles.notifUnread]}>
              <Text style={styles.rowTitle}>{item.title}</Text>
              <Text style={styles.notifBody}>{item.message}</Text>
              <Text style={styles.notifTime}>{formatDateTime(item.created_at)}</Text>
            </Card>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: 32 },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.lg,
  },
  bellBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  bellDot: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: colors.danger,
    alignItems: "center",
    justifyContent: "center",
  },
  bellDotText: { color: colors.white, fontSize: 10, fontWeight: "700" },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  kpiCard: { width: "48%", paddingVertical: spacing.md },
  kpiValue: { fontSize: 26, fontWeight: "800", color: colors.primary },
  kpiLabel: { fontSize: 12, color: colors.textMuted, marginTop: 2, fontWeight: "600" },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.text,
    marginBottom: spacing.sm,
  },
  seeAll: { fontSize: 12, fontWeight: "700", color: colors.primary },
  quickRow: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.xl },
  quickBtn: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    alignItems: "center",
    gap: 8,
  },
  quickIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  quickLabel: { fontSize: 12, fontWeight: "700", color: colors.text, textAlign: "center" },
  rowCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  rowTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
  rowMeta: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  emptyText: { fontSize: 13, color: colors.textMuted },
  notifCard: { marginBottom: spacing.sm, gap: 4 },
  notifUnread: { borderColor: colors.primaryBorder, backgroundColor: "#F8FCF9" },
  notifBody: { fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
  notifTime: { fontSize: 11, color: colors.textLight, marginTop: 2 },
});
