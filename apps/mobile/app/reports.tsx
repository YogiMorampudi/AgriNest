import { useQuery } from "@tanstack/react-query";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { getFarmSummary, getInventoryReport, listActivities, listOrders } from "../src/api";
import { Card, LoadingView } from "../src/components/ui";
import { formatINR } from "../src/format";
import { spacing } from "../src/theme";
import { useTheme } from "../src/theme-context";

export default function ReportsScreen() {
  const { colors } = useTheme();
  const summaryQ = useQuery({ queryKey: ["farm-summary"], queryFn: getFarmSummary });
  const invReportQ = useQuery({ queryKey: ["inventory-report"], queryFn: getInventoryReport });
  const salesQ = useQuery({ queryKey: ["orders", "seller"], queryFn: () => listOrders("seller") });
  const harvestQ = useQuery({
    queryKey: ["activities", "harvest"],
    queryFn: () => listActivities({ activity_type: "harvest" }),
  });

  if (summaryQ.isLoading && invReportQ.isLoading && salesQ.isLoading) {
    return <LoadingView label="Generating live reports..." />;
  }

  const summary = summaryQ.data;
  const inv = invReportQ.data;
  const sellerOrders = salesQ.data ?? [];
  const harvestLogs = harvestQ.data ?? [];

  const paidSales = sellerOrders
    .filter((o) => o.payment_status === "paid")
    .reduce((sum, o) => sum + Number(o.final_payable_amount || o.total_price || 0), 0);
  const pendingSales = sellerOrders
    .filter((o) => o.payment_status !== "paid" && !["rejected", "cancelled"].includes(o.status))
    .reduce((sum, o) => sum + Number(o.final_payable_amount || o.total_price || 0), 0);
  const deliveredCount = sellerOrders.filter((o) => o.status === "delivered").length;

  const refreshing = summaryQ.isRefetching || invReportQ.isRefetching || salesQ.isRefetching;

  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40, backgroundColor: colors.bg }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void summaryQ.refetch();
            void invReportQ.refetch();
            void salesQ.refetch();
            void harvestQ.refetch();
          }}
          tintColor={colors.primary}
        />
      }
    >
      <Text style={[styles.section, { color: colors.text }]}>Sales Summary</Text>
      <View style={styles.grid}>
        <Card style={styles.tile}>
          <Text style={[styles.val, { color: colors.success }]}>{formatINR(paidSales)}</Text>
          <Text style={[styles.lbl, { color: colors.textMuted }]}>Paid Revenue</Text>
        </Card>
        <Card style={styles.tile}>
          <Text style={[styles.val, { color: colors.warning }]}>{formatINR(pendingSales)}</Text>
          <Text style={[styles.lbl, { color: colors.textMuted }]}>Pending Payment</Text>
        </Card>
        <Card style={styles.tile}>
          <Text style={[styles.val, { color: colors.primary }]}>{sellerOrders.length}</Text>
          <Text style={[styles.lbl, { color: colors.textMuted }]}>Total Orders</Text>
        </Card>
        <Card style={styles.tile}>
          <Text style={[styles.val, { color: colors.info }]}>{deliveredCount}</Text>
          <Text style={[styles.lbl, { color: colors.textMuted }]}>Delivered</Text>
        </Card>
      </View>

      <Text style={[styles.section, { color: colors.text }]}>Farm & Harvest Summary</Text>
      <Card style={{ marginBottom: spacing.lg, gap: 8 }}>
        <StatRow label="Total Farms" value={String(summary?.farm_count ?? 0)} />
        <StatRow label="Total Land Area" value={`${summary?.total_acres ?? "0"} acres`} />
        <StatRow label="Allocated Area" value={`${summary?.allocated_acres ?? "0"} acres`} />
        <StatRow label="Active Crops" value={String(summary?.active_crop_count ?? 0)} />
        <StatRow label="Harvest Log Entries" value={String(harvestLogs.length)} />
        {summary?.total_activity_cost ? (
          <StatRow label="Total Activity Cost" value={formatINR(summary.total_activity_cost)} />
        ) : null}
      </Card>

      <Text style={[styles.section, { color: colors.text }]}>Inventory Health</Text>
      <Card style={{ marginBottom: spacing.lg, gap: 8 }}>
        <StatRow label="Total Stock Items" value={String(inv?.total_items ?? "—")} />
        <StatRow label="Low Stock Items" value={String(inv?.low_stock_count ?? "—")} />
        <StatRow label="Expiring Soon" value={String(inv?.expiring_soon_count ?? "—")} />
        <StatRow label="Expired Items" value={String(inv?.expired_count ?? "—")} />
        {inv?.total_stock_value ? (
          <StatRow label="Total Stock Value" value={formatINR(inv.total_stock_value)} />
        ) : null}
      </Card>
    </ScrollView>
  );
}

function StatRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.statRow}>
      <Text style={{ fontSize: 13, color: colors.textMuted }}>{label}</Text>
      <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: 15, fontWeight: "700", marginBottom: spacing.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.lg },
  tile: { width: "48%", paddingVertical: spacing.md },
  val: { fontSize: 20, fontWeight: "800" },
  lbl: { fontSize: 12, marginTop: 2, fontWeight: "600" },
  statRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
});
