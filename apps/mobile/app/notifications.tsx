import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Bell, CheckCheck } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { listNotificationsFeed, markAllNotificationsRead, markNotificationRead } from "../src/api";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingView,
  SegmentedControl,
} from "../src/components/ui";
import { formatDateTime, humanize } from "../src/format";
import { spacing } from "../src/theme";
import { useTheme } from "../src/theme-context";

export default function NotificationsScreen() {
  const qc = useQueryClient();
  const { colors } = useTheme();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [error, setError] = useState("");

  const feedQuery = useQuery({
    queryKey: ["notifications-feed"],
    queryFn: listNotificationsFeed,
  });

  const readOneMutation = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["notifications-feed"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not update notification."),
  });

  const readAllMutation = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["notifications-feed"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      setError("");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not mark all read."),
  });

  const allItems = useMemo(() => feedQuery.data?.results ?? [], [feedQuery.data]);
  const unreadCount = feedQuery.data?.unread_count ?? allItems.filter((n) => !n.is_read).length;
  const visible = useMemo(
    () => (filter === "unread" ? allItems.filter((n) => !n.is_read) : allItems),
    [allItems, filter],
  );

  if (feedQuery.isLoading) {
    return <LoadingView label="Loading notifications..." />;
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.scroll, { backgroundColor: colors.bg }]}
      refreshControl={
        <RefreshControl
          refreshing={feedQuery.isRefetching}
          onRefresh={() => void feedQuery.refetch()}
          tintColor={colors.primary}
        />
      }
    >
      <ErrorBanner message={error || (feedQuery.isError ? "Could not load notifications." : "")} />

      <View style={styles.topBar}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Bell size={18} color={colors.primary} />
          <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>
            {unreadCount} unread
          </Text>
        </View>
        {unreadCount > 0 ? (
          <Button
            label="Mark all read"
            variant="secondary"
            compact
            loading={readAllMutation.isPending}
            onPress={() => readAllMutation.mutate()}
          />
        ) : null}
      </View>

      <View style={{ marginBottom: spacing.lg }}>
        <SegmentedControl
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: `All (${allItems.length})` },
            { value: "unread", label: `Unread (${unreadCount})` },
          ]}
        />
      </View>

      {visible.length === 0 ? (
        <EmptyState
          title={filter === "unread" ? "All caught up!" : "No notifications yet"}
          message="Order requests, approvals, rejections, payment confirmations, and pickup OTP updates appear here."
        />
      ) : (
        visible.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => {
              if (!item.is_read) readOneMutation.mutate(item.id);
              if (item.order) router.push(`/orders/${item.order}`);
            }}
            style={{ marginBottom: spacing.sm }}
          >
            <Card
              style={[
                { gap: 6 },
                !item.is_read && { borderColor: colors.primaryBorder, borderWidth: 1.5 },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text, flex: 1 }}>
                  {item.title}
                </Text>
                {!item.is_read ? (
                  <Badge label="New" bg={colors.primarySoft} fg={colors.primary} />
                ) : (
                  <CheckCheck size={14} color={colors.textLight} />
                )}
              </View>
              <Text style={{ fontSize: 13, color: colors.textSecondary, lineHeight: 19 }}>
                {item.message}
              </Text>
              <View style={styles.rowBetween}>
                <Badge
                  label={humanize(item.notification_type)}
                  bg={colors.bgSubtle}
                  fg={colors.textMuted}
                />
                <Text style={{ fontSize: 11, color: colors.textLight }}>
                  {formatDateTime(item.created_at)}
                </Text>
              </View>
            </Card>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.lg, paddingBottom: 40, flexGrow: 1 },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.md,
  },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
});
