import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { MessageSquare, Send } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { listEnquiries, listMyListings, replyEnquiry } from "../src/api";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingView,
  SegmentedControl,
  SuccessBanner,
  TextField,
} from "../src/components/ui";
import { formatDateTime } from "../src/format";
import { spacing } from "../src/theme";
import { useTheme } from "../src/theme-context";

export default function EnquiriesScreen() {
  const qc = useQueryClient();
  const { colors } = useTheme();
  const [tab, setTab] = useState<"received" | "sent">("received");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const enquiriesQuery = useQuery({ queryKey: ["enquiries"], queryFn: listEnquiries });
  const myListingsQuery = useQuery({ queryKey: ["listings", "mine"], queryFn: listMyListings });

  const replyMutation = useMutation({
    mutationFn: ({ id, reply }: { id: string; reply: string }) => replyEnquiry(id, reply),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: ["enquiries"] });
      setReplyDrafts((prev) => ({ ...prev, [updated.id]: "" }));
      setSuccess("Reply sent to buyer.");
      setError("");
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Could not send reply.");
      setSuccess("");
    },
  });

  const myListingIds = useMemo(
    () => new Set((myListingsQuery.data ?? []).map((l) => l.id)),
    [myListingsQuery.data],
  );

  const allEnquiries = useMemo(() => enquiriesQuery.data ?? [], [enquiriesQuery.data]);
  const received = useMemo(
    () =>
      allEnquiries.filter((e) =>
        e.is_recipient !== undefined ? e.is_recipient : myListingIds.has(e.listing),
      ),
    [allEnquiries, myListingIds],
  );
  const sent = useMemo(
    () =>
      allEnquiries.filter((e) =>
        e.is_recipient !== undefined ? !e.is_recipient : !myListingIds.has(e.listing),
      ),
    [allEnquiries, myListingIds],
  );

  const list = tab === "received" ? received : sent;
  const refreshing = enquiriesQuery.isRefetching || myListingsQuery.isRefetching;

  if (enquiriesQuery.isLoading) {
    return <LoadingView label="Loading enquiries..." />;
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.scroll, { backgroundColor: colors.bg }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void enquiriesQuery.refetch();
            void myListingsQuery.refetch();
          }}
          tintColor={colors.primary}
        />
      }
    >
      <ErrorBanner message={error || (enquiriesQuery.isError ? "Could not load enquiries." : "")} />
      <SuccessBanner message={success} />

      <View style={{ marginBottom: spacing.lg }}>
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: "received", label: `Received (${received.length})` },
            { value: "sent", label: `Sent (${sent.length})` },
          ]}
        />
      </View>

      {list.length === 0 ? (
        <EmptyState
          title={tab === "received" ? "No buyer enquiries yet" : "No sent enquiries yet"}
          message={
            tab === "received"
              ? "Questions buyers send on your produce listings will appear here."
              : "Tap any produce listing in the Marketplace to ask the seller a question."
          }
          actionLabel={tab === "sent" ? "Browse Marketplace" : undefined}
          onAction={tab === "sent" ? () => router.push("/(tabs)/market") : undefined}
        />
      ) : (
        list.map((enq) => {
          const isReplied = Boolean(enq.reply);
          const draft = replyDrafts[enq.id] ?? "";
          return (
            <Card key={enq.id} style={{ marginBottom: spacing.md, gap: 8 }}>
              <View style={styles.rowBetween}>
                <Pressable
                  onPress={() => router.push(`/market/${enq.listing}`)}
                  style={{ flex: 1 }}
                >
                  <Text style={{ fontSize: 15, fontWeight: "800", color: colors.primary }}>
                    {enq.listing_title}
                  </Text>
                </Pressable>
                <Badge
                  label={isReplied ? "Replied" : "Awaiting Reply"}
                  bg={isReplied ? colors.successSoft : colors.warningSoft}
                  fg={isReplied ? colors.success : colors.warning}
                />
              </View>

              <Text style={{ fontSize: 12, color: colors.textMuted }}>
                {tab === "received"
                  ? `From buyer: ${enq.sender_name}`
                  : `To seller: ${enq.recipient_name}`}{" "}
                • {formatDateTime(enq.created_at)}
              </Text>

              <View style={[styles.msgBox, { backgroundColor: colors.bgSubtle }]}>
                <MessageSquare size={14} color={colors.textSecondary} style={{ marginTop: 2 }} />
                <Text style={{ flex: 1, fontSize: 13, color: colors.text, lineHeight: 19 }}>
                  {enq.message}
                </Text>
              </View>

              {isReplied ? (
                <View
                  style={[
                    styles.replyBox,
                    { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700", color: colors.primary }}>
                    Seller Reply {enq.replied_at ? `• ${formatDateTime(enq.replied_at)}` : ""}
                  </Text>
                  <Text style={{ fontSize: 13, color: colors.text, lineHeight: 19, marginTop: 2 }}>
                    {enq.reply}
                  </Text>
                </View>
              ) : tab === "received" ? (
                <View style={{ marginTop: spacing.xs }}>
                  <TextField
                    label="Write reply"
                    value={draft}
                    onChangeText={(txt) => setReplyDrafts((prev) => ({ ...prev, [enq.id]: txt }))}
                    placeholder="Share freshness, bulk price, or pickup timings..."
                    multiline
                  />
                  <Button
                    label="Send Reply"
                    compact
                    loading={replyMutation.isPending}
                    disabled={!draft.trim()}
                    onPress={() => replyMutation.mutate({ id: enq.id, reply: draft.trim() })}
                  />
                </View>
              ) : (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Send size={12} color={colors.textLight} />
                  <Text style={{ fontSize: 12, color: colors.textMuted }}>
                    Waiting for seller reply.
                  </Text>
                </View>
              )}
            </Card>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.lg, paddingBottom: 40, flexGrow: 1 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  msgBox: {
    flexDirection: "row",
    gap: 8,
    padding: spacing.md,
    borderRadius: 10,
  },
  replyBox: {
    padding: spacing.md,
    borderRadius: 10,
    borderWidth: 1,
  },
});
