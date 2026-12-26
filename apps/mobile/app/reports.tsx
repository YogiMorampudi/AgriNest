import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { ChevronRight, Download } from "lucide-react-native";
import { useState } from "react";
import { Pressable, RefreshControl, Share, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  exportInventoryCsv,
  getFarmSummary,
  getInventoryReport,
  listActivities,
  listOrders,
} from "../src/api";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingView,
  SegmentedControl,
} from "../src/components/ui";
import { formatDate, formatINR, humanize, orderStatusTone } from "../src/format";
import { spacing } from "../src/theme";
import { useTheme } from "../src/theme-context";

type ReportTab = "overview" | "sales" | "inventory";

export default function ReportsScreen() {
  const { colors } = useTheme();
  const [tab, setTab] = useState<ReportTab>("overview");
  const [csvBusy, setCsvBusy] = useState(false);
  const [error, setError] = useState("");

  const summaryQ = useQuery({ queryKey: ["farm-summary"], queryFn: getFarmSummary });
  const invReportQ = useQuery({ queryKey: ["inventory-report"], queryFn: () => getInventoryReport() });
  const salesQ = useQuery({ queryKey: ["orders", "seller"], queryFn: () => listOrders("seller") });
  const buyerQ = useQuery({ queryKey: ["orders", "buyer"], queryFn: () => listOrders("buyer") });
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
  const buyerOrders = buyerQ.data ?? [];
  const harvestLogs = harvestQ.data ?? [];

  const paidSales = sellerOrders
    .filter((o) => o.payment_status === "paid")
    .reduce((sum, o) => sum + Number(o.final_payable_amount || o.total_price || 0), 0);
  const pendingSales = sellerOrders
    .filter((o) => !["paid", "refunded"].includes(o.payment_status) && !["rejected", "cancelled"].includes(o.status))
    .reduce((sum, o) => sum + Number(o.final_payable_amount || o.total_price || 0), 0);
  const refundedSales = sellerOrders
    .filter((o) => o.payment_status === "refunded")
    .reduce((sum, o) => sum + Number(o.refund_amount || o.final_payable_amount || 0), 0);
  const deliveredCount = sellerOrders.filter((o) => o.status === "delivered").length;
  const upiCount = sellerOrders.filter((o) => o.payment_method === "online_upi").length;
  const pickupPayCount = sellerOrders.filter((o) => o.payment_method === "pay_at_pickup").length;
  const buyerSpend = buyerOrders
    .filter((o) => o.payment_status === "paid")
    .reduce((sum, o) => sum + Number(o.final_payable_amount || o.total_price || 0), 0);

  const maxTrend = Math.max(1, ...(summary?.monthly_activity_trend ?? []).map((t) => t.activities || 0));
  const refreshing = summaryQ.isRefetching || invReportQ.isRefetching || salesQ.isRefetching;

  async function handleExportCsv() {
    setCsvBusy(true);
    setError("");
    try {
      const csv = await exportInventoryCsv();
      await Share.share({
        title: "AgriNest Inventory Report (CSV)",
        message: csv,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export inventory CSV.");
    } finally {
      setCsvBusy(false);
    }
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40, backgroundColor: colors.bg, flexGrow: 1 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void summaryQ.refetch();
            void invReportQ.refetch();
            void salesQ.refetch();
            void buyerQ.refetch();
            void harvestQ.refetch();
          }}
          tintColor={colors.primary}
        />
      }
    >
      <ErrorBanner message={error} />

      <View style={{ marginBottom: spacing.lg }}>
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: "overview", label: "Analytics" },
            { value: "sales", label: "Sales & Ledger" },
            { value: "inventory", label: "Inventory" },
          ]}
        />
      </View>

      {tab === "overview" ? (
        <>
          <Text style={[styles.section, { color: colors.text }]}>Farm &amp; Crop Analytics</Text>
          <View style={styles.grid}>
            <Card style={styles.tile}>
              <Text style={[styles.val, { color: colors.primary }]}>{summary?.farm_count ?? 0}</Text>
              <Text style={[styles.lbl, { color: colors.textMuted }]}>Farms ({summary?.total_acres ?? "0"} ac)</Text>
            </Card>
            <Card style={styles.tile}>
              <Text style={[styles.val, { color: colors.primary }]}>
                {summary?.active_crop_count ?? 0} / {summary?.crop_count ?? 0}
              </Text>
              <Text style={[styles.lbl, { color: colors.textMuted }]}>Active / Total Crops</Text>
            </Card>
            <Card style={styles.tile}>
              <Text style={[styles.val, { color: colors.info }]}>
                {(summary?.total_plants ?? 0).toLocaleString("en-IN")}
              </Text>
              <Text style={[styles.lbl, { color: colors.textMuted }]}>Plants / Trees</Text>
            </Card>
            <Card style={styles.tile}>
              <Text style={[styles.val, { color: colors.warning }]}>
                {formatINR(summary?.total_activity_cost ?? 0)}
              </Text>
              <Text style={[styles.lbl, { color: colors.textMuted }]}>
                Activity Spend ({summary?.activity_count ?? 0} logs)
              </Text>
            </Card>
          </View>

          {summary && summary.monthly_activity_trend.length > 0 ? (
            <Card style={{ marginBottom: spacing.lg }}>
              <Text style={[styles.section, { color: colors.text }]}>6-Month Activity &amp; Cost Trend</Text>
              <View style={styles.chartRow}>
                {summary.monthly_activity_trend.map((m) => {
                  const heightPct = Math.max(8, Math.round((m.activities / maxTrend) * 100));
                  return (
                    <View key={m.label} style={styles.barCol}>
                      <Text style={{ fontSize: 10, fontWeight: "700", color: colors.text }}>{m.activities}</Text>
                      <View style={[styles.barTrack, { backgroundColor: colors.bgSubtle }]}>
                        <View style={[styles.barFill, { height: `${heightPct}%`, backgroundColor: colors.primary }]} />
                      </View>
                      <Text style={{ fontSize: 10, fontWeight: "600", color: colors.textMuted }}>{m.label}</Text>
                      <Text style={{ fontSize: 9, color: colors.textLight }}>
                        {m.cost > 0 ? `₹${Math.round(m.cost)}` : "—"}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </Card>
          ) : null}

          <Card style={{ marginBottom: spacing.lg, gap: 8 }}>
            <Text style={[styles.section, { color: colors.text, marginBottom: 2 }]}>Land &amp; Harvest Allocation</Text>
            <StatRow label="Allocated Crop Area" value={`${summary?.allocated_acres ?? "0"} acres`} />
            <StatRow label="Unallocated Land" value={`${summary?.unallocated_acres ?? "0"} acres`} />
            <StatRow label="Harvest Activity Logs" value={String(harvestLogs.length)} />
          </Card>

          {summary?.category_distribution && summary.category_distribution.length > 0 ? (
            <Card style={{ marginBottom: spacing.lg, gap: 8 }}>
              <Text style={[styles.section, { color: colors.text, marginBottom: 2 }]}>Crop Categories</Text>
              {summary.category_distribution.map((cat) => (
                <StatRow key={cat.key} label={cat.name} value={`${cat.value} crops • ${cat.acres} ac`} />
              ))}
            </Card>
          ) : null}

          {summary?.growth_stage_counts && summary.growth_stage_counts.length > 0 ? (
            <Card style={{ marginBottom: spacing.lg, gap: 8 }}>
              <Text style={[styles.section, { color: colors.text, marginBottom: 2 }]}>Growth Stages</Text>
              {summary.growth_stage_counts.map((st) => (
                <StatRow key={st.key} label={st.name} value={`${st.value} crops`} />
              ))}
            </Card>
          ) : null}
        </>
      ) : tab === "sales" ? (
        <>
          <Text style={[styles.section, { color: colors.text }]}>Sales &amp; Payment Summary</Text>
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
              <Text style={[styles.lbl, { color: colors.textMuted }]}>Seller Orders ({deliveredCount} delivered)</Text>
            </Card>
            <Card style={styles.tile}>
              <Text style={[styles.val, { color: colors.info }]}>{formatINR(refundedSales)}</Text>
              <Text style={[styles.lbl, { color: colors.textMuted }]}>Refunded Volume</Text>
            </Card>
          </View>

          <Card style={{ marginBottom: spacing.lg, gap: 8 }}>
            <StatRow label="Online / UPI Orders (Seller)" value={String(upiCount)} />
            <StatRow label="Pay at Pickup Orders (Seller)" value={String(pickupPayCount)} />
            <StatRow label="Buyer Paid Spend" value={formatINR(buyerSpend)} />
          </Card>

          <Text style={[styles.section, { color: colors.text }]}>Recent Sales Transactions</Text>
          {sellerOrders.length === 0 ? (
            <Card>
              <Text style={{ fontSize: 13, color: colors.textMuted }}>No sales transactions yet.</Text>
            </Card>
          ) : (
            sellerOrders.slice(0, 12).map((o) => {
              const payTone = orderStatusTone(o.payment_status, colors);
              return (
                <Pressable key={o.id} onPress={() => router.push(`/orders/${o.id}`)} style={{ marginBottom: spacing.sm }}>
                  <Card style={styles.rowCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }}>{o.listing_title}</Text>
                      <Text style={{ fontSize: 12, color: colors.textMuted }}>
                        {o.buyer_name} • {o.payment_method_label} • {formatDate(o.created_at)}
                      </Text>
                    </View>
                    <View style={{ alignItems: "flex-end", gap: 4 }}>
                      <Text style={{ fontSize: 14, fontWeight: "800", color: colors.primary }}>
                        {formatINR(o.final_payable_amount || o.total_price)}
                      </Text>
                      <Badge label={o.payment_status_label} bg={payTone.bg} fg={payTone.fg} />
                    </View>
                  </Card>
                </Pressable>
              );
            })
          )}
        </>
      ) : (
        <>
          <View style={styles.between}>
            <Text style={[styles.section, { color: colors.text, marginBottom: 0 }]}>Inventory Health</Text>
            <Button
              label="Export CSV"
              variant="secondary"
              compact
              loading={csvBusy}
              onPress={() => void handleExportCsv()}
            />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: spacing.md, marginTop: 4 }}>
            <Download size={13} color={colors.textMuted} />
            <Text style={{ fontSize: 11, color: colors.textMuted }}>
              Generates live CSV export directly from Django inventory report.
            </Text>
          </View>

          <Card style={{ marginBottom: spacing.lg, gap: 8 }}>
            <StatRow label="Total Stock Items" value={String(inv?.total_items ?? "—")} />
            <StatRow label="Total Stock Value" value={inv ? formatINR(inv.total_value) : "—"} />
            <StatRow label="Low Stock Items" value={String(inv?.low_stock_count ?? "—")} />
            <StatRow label="Expiring Within 30 Days" value={String(inv?.expiring_soon_count ?? "—")} />
            <StatRow label="Expired Items" value={String(inv?.expired_count ?? "—")} />
            <StatRow label="30-Day Purchase Spend" value={inv ? formatINR(inv.purchase_spend_30d) : "—"} />
            <StatRow label="30-Day Stock Usages" value={String(inv?.usage_count_30d ?? "—")} />
          </Card>

          {inv?.by_category && inv.by_category.length > 0 ? (
            <Card style={{ marginBottom: spacing.lg, gap: 8 }}>
              <Text style={[styles.section, { color: colors.text, marginBottom: 2 }]}>Value by Category</Text>
              {inv.by_category.map((row) => (
                <StatRow key={row.key} label={row.name} value={`${row.count} items • ${formatINR(row.value)}`} />
              ))}
            </Card>
          ) : null}

          {inv?.low_stock_items && inv.low_stock_items.length > 0 ? (
            <View style={{ marginBottom: spacing.lg }}>
              <Text style={[styles.section, { color: colors.text }]}>Low Stock Alerts</Text>
              {inv.low_stock_items.map((item) => (
                <Pressable key={item.id} onPress={() => router.push(`/inventory/${item.id}`)} style={{ marginBottom: spacing.xs }}>
                  <Card style={styles.rowCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }}>{item.name}</Text>
                      <Text style={{ fontSize: 12, color: colors.textMuted }}>
                        {item.farm_name} • {item.quantity}/{item.reorder_level} {item.unit}
                      </Text>
                    </View>
                    <ChevronRight size={16} color={colors.textLight} />
                  </Card>
                </Pressable>
              ))}
            </View>
          ) : null}

          {inv?.recent_transactions && inv.recent_transactions.length > 0 ? (
            <View style={{ marginBottom: spacing.lg }}>
              <Text style={[styles.section, { color: colors.text }]}>Recent Stock Movements</Text>
              {inv.recent_transactions.map((tx) => {
                const tone = orderStatusTone(tx.transaction_type, colors);
                return (
                  <Card key={tx.id} style={{ marginBottom: spacing.xs, gap: 4 }}>
                    <View style={styles.between}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text, flex: 1 }}>
                        {tx.item_name}
                      </Text>
                      <Badge
                        label={`${humanize(tx.transaction_type)} ${tx.quantity} ${tx.unit}`}
                        bg={tone.bg}
                        fg={tone.fg}
                      />
                    </View>
                    <Text style={{ fontSize: 12, color: colors.textMuted }}>
                      {tx.farm_name} • {formatDate(tx.performed_on)} • {tx.recorded_by_name}
                    </Text>
                  </Card>
                );
              })}
            </View>
          ) : null}
        </>
      )}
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
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.lg },
  tile: { width: "48%", paddingVertical: spacing.md },
  val: { fontSize: 19, fontWeight: "800" },
  lbl: { fontSize: 11, marginTop: 2, fontWeight: "600" },
  statRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rowCard: { flexDirection: "row", alignItems: "center", gap: 8 },
  chartRow: { flexDirection: "row", justifyContent: "space-between", height: 118, alignItems: "flex-end" },
  barCol: { flex: 1, alignItems: "center", gap: 3 },
  barTrack: { width: 16, height: 64, borderRadius: 6, justifyContent: "flex-end", overflow: "hidden" },
  barFill: { width: "100%", borderRadius: 6 },
});
