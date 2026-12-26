import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Flag, ShieldCheck, ShoppingBag, Store, Users } from "lucide-react-native";
import { useState } from "react";
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { getAdminOverview, moderateAdminReport, toggleAdminUser } from "../src/api";
import { useAuth } from "../src/auth-context";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingView,
  SegmentedControl,
  SuccessBanner,
} from "../src/components/ui";
import { formatINR, humanize, orderStatusTone } from "../src/format";
import { spacing } from "../src/theme";
import { useTheme } from "../src/theme-context";

type AdminTab = "reports" | "users" | "orders" | "categories";

export default function AdminScreen() {
  const qc = useQueryClient();
  const { profile } = useAuth();
  const { colors } = useTheme();
  const [tab, setTab] = useState<AdminTab>("reports");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const isAdmin = profile?.role === "super_admin";

  const overviewQuery = useQuery({
    queryKey: ["admin-overview"],
    queryFn: getAdminOverview,
    enabled: isAdmin,
  });

  const reportMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "dismiss" | "pause_listing" }) =>
      moderateAdminReport(id, action),
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({ queryKey: ["admin-overview"] });
      void qc.invalidateQueries({ queryKey: ["listings"] });
      setSuccess(
        vars.action === "pause_listing" ? "Listing paused & report actioned." : "Report dismissed.",
      );
      setError("");
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Moderation action failed.");
      setSuccess("");
    },
  });

  const userMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: number; isActive: boolean }) => toggleAdminUser(id, isActive),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ["admin-overview"] });
      setSuccess(`User account ${res.is_active ? "activated" : "deactivated"}.`);
      setError("");
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Could not update user.");
      setSuccess("");
    },
  });

  if (!isAdmin) {
    return (
      <View style={[styles.scroll, { backgroundColor: colors.bg, flex: 1 }]}>
        <EmptyState
          title="Super Admin access required"
          message="Platform moderation is restricted to super_admin accounts."
        />
      </View>
    );
  }

  if (overviewQuery.isLoading) {
    return <LoadingView label="Loading platform overview..." />;
  }

  const data = overviewQuery.data;
  if (!data) {
    return (
      <View style={[styles.scroll, { backgroundColor: colors.bg, flex: 1 }]}>
        <ErrorBanner
          message={
            overviewQuery.error instanceof Error
              ? overviewQuery.error.message
              : "Could not load admin overview."
          }
        />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.scroll, { backgroundColor: colors.bg }]}
      refreshControl={
        <RefreshControl
          refreshing={overviewQuery.isRefetching}
          onRefresh={() => void overviewQuery.refetch()}
          tintColor={colors.primary}
        />
      }
    >
      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <View style={styles.kpiGrid}>
        <Card style={styles.kpiTile}>
          <Text style={[styles.kpiVal, { color: colors.primary }]}>{data.stats.total_users}</Text>
          <Text style={[styles.kpiLbl, { color: colors.textMuted }]}>Total Users</Text>
        </Card>
        <Card style={styles.kpiTile}>
          <Text style={[styles.kpiVal, { color: colors.primary }]}>
            {data.stats.active_listings} / {data.stats.total_listings}
          </Text>
          <Text style={[styles.kpiLbl, { color: colors.textMuted }]}>Active Listings</Text>
        </Card>
        <Card style={styles.kpiTile}>
          <Text style={[styles.kpiVal, { color: colors.success }]}>
            {formatINR(data.stats.gross_order_volume)}
          </Text>
          <Text style={[styles.kpiLbl, { color: colors.textMuted }]}>
            GMV ({data.stats.total_orders} orders)
          </Text>
        </Card>
        <Card style={styles.kpiTile}>
          <Text
            style={[
              styles.kpiVal,
              { color: data.stats.open_reports > 0 ? colors.danger : colors.primary },
            ]}
          >
            {data.stats.open_reports}
          </Text>
          <Text style={[styles.kpiLbl, { color: colors.textMuted }]}>Open Reports</Text>
        </Card>
      </View>

      <View style={{ marginBottom: spacing.lg }}>
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: "reports", label: `Reports (${data.reports.length})` },
            { value: "users", label: `Users (${data.users.length})` },
            { value: "orders", label: `Orders (${data.recent_orders.length})` },
            { value: "categories", label: "Categories" },
          ]}
        />
      </View>

      {tab === "reports" ? (
        data.reports.length === 0 ? (
          <EmptyState title="No reported listings" message="Marketplace reports appear here." />
        ) : (
          data.reports.map((rep) => {
            const tone = orderStatusTone(rep.status, colors);
            return (
              <Card key={rep.id} style={{ marginBottom: spacing.sm, gap: 8 }}>
                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                    <Flag size={15} color={colors.danger} />
                    <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text, flex: 1 }}>
                      {rep.listing_title}
                    </Text>
                  </View>
                  <Badge label={rep.status_label} bg={tone.bg} fg={tone.fg} />
                </View>
                <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textSecondary }}>
                  Reason: {rep.reason}
                </Text>
                <Text style={{ fontSize: 12, color: colors.textMuted }}>
                  Reported by {rep.reporter_name}
                  {rep.details ? ` • ${rep.details}` : ""}
                </Text>
                {rep.status === "open" ? (
                  <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: 4 }}>
                    <Button
                      label="Pause Listing"
                      variant="danger"
                      compact
                      loading={reportMutation.isPending}
                      onPress={() => reportMutation.mutate({ id: rep.id, action: "pause_listing" })}
                      style={{ flex: 1 }}
                    />
                    <Button
                      label="Dismiss"
                      variant="secondary"
                      compact
                      loading={reportMutation.isPending}
                      onPress={() => reportMutation.mutate({ id: rep.id, action: "dismiss" })}
                      style={{ flex: 1 }}
                    />
                  </View>
                ) : null}
              </Card>
            );
          })
        )
      ) : tab === "users" ? (
        data.users.map((u) => (
          <Card key={u.id} style={{ marginBottom: spacing.sm, gap: 6 }}>
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                <Users size={15} color={colors.primary} />
                <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>
                  {u.full_name}
                </Text>
              </View>
              <Badge
                label={u.is_active ? "Active" : "Disabled"}
                bg={u.is_active ? colors.successSoft : colors.dangerSoft}
                fg={u.is_active ? colors.success : colors.danger}
              />
            </View>
            <Text style={{ fontSize: 12, color: colors.textMuted }}>
              {u.email} • {humanize(u.role)} • {u.email_verified ? "Verified" : "Unverified"}
            </Text>
            <Button
              label={u.is_active ? "Deactivate User" : "Activate User"}
              variant={u.is_active ? "danger" : "secondary"}
              compact
              loading={userMutation.isPending}
              onPress={() =>
                Alert.alert(
                  `${u.is_active ? "Deactivate" : "Activate"} user?`,
                  `Update access for ${u.email}?`,
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Confirm",
                      onPress: () => userMutation.mutate({ id: u.id, isActive: !u.is_active }),
                    },
                  ],
                )
              }
            />
          </Card>
        ))
      ) : tab === "orders" ? (
        data.recent_orders.map((o) => {
          const tone = orderStatusTone(o.status, colors);
          return (
            <Card key={o.id} style={{ marginBottom: spacing.sm, gap: 6 }}>
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                  <ShoppingBag size={15} color={colors.primary} />
                  <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text, flex: 1 }}>
                    {o.listing_title}
                  </Text>
                </View>
                <Badge label={o.status_label} bg={tone.bg} fg={tone.fg} />
              </View>
              <Text style={{ fontSize: 12, color: colors.textMuted }}>
                {o.buyer_name} → {o.seller_name} • {formatINR(o.final_payable_amount || o.total_price)}
              </Text>
            </Card>
          );
        })
      ) : (
        data.categories.map((c) => (
          <Card key={c.key} style={[styles.rowBetween, { marginBottom: spacing.sm }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Store size={15} color={colors.primary} />
              <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }}>{c.name}</Text>
            </View>
            <Badge label={`${c.count} listings`} bg={colors.primarySoft} fg={colors.primary} />
          </Card>
        ))
      )}

      <View style={styles.footerHint}>
        <ShieldCheck size={14} color={colors.textLight} />
        <Text style={{ fontSize: 11, color: colors.textLight }}>
          Protected by Super Admin role check on backend.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.lg, paddingBottom: 40, flexGrow: 1 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.lg },
  kpiTile: { width: "48%", paddingVertical: spacing.md },
  kpiVal: { fontSize: 20, fontWeight: "800" },
  kpiLbl: { fontSize: 12, marginTop: 2, fontWeight: "600" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  footerHint: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: spacing.md,
  },
});
