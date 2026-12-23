import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { CheckCheck, LogOut } from "lucide-react-native";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { listNotifications, markAllNotificationsRead, markNotificationRead } from "../../src/api";
import { apiBase, updateProfileMobile } from "../../src/auth";
import { useAuth } from "../../src/auth-context";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  ScreenHeader,
  SuccessBanner,
  TextField,
} from "../../src/components/ui";
import { formatDateTime, humanize } from "../../src/format";
import { colors, spacing } from "../../src/theme";

export default function ProfileTab() {
  const qc = useQueryClient();
  const { profile, setProfile, signOut } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [mobileNumber, setMobileNumber] = useState(profile?.mobile_number ?? "");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  const notifQuery = useQuery({ queryKey: ["notifications"], queryFn: listNotifications });
  const notifications = notifQuery.data ?? [];

  const updateMutation = useMutation({
    mutationFn: updateProfileMobile,
    onSuccess: (updated) => {
      setProfile(updated);
      setSuccess("Profile updated.");
      setError("");
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Could not update profile.");
      setSuccess("");
    },
  });

  const readAllMutation = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const readOneMutation = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      qc.clear();
      router.replace("/(auth)/login");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={notifQuery.isRefetching}
            onRefresh={() => void notifQuery.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        <ScreenHeader eyebrow="ACCOUNT" title="Profile" subtitle={profile?.email ?? ""} />

        <Card style={styles.card}>
          <View style={styles.badgeRow}>
            <Badge
              label={humanize(profile?.role)}
              bg={colors.primarySoft}
              fg={colors.primary}
            />
            <Badge
              label={profile?.email_verified ? "Email verified" : "Unverified"}
              bg={profile?.email_verified ? colors.successSoft : colors.warningSoft}
              fg={profile?.email_verified ? colors.success : colors.warning}
            />
          </View>

          <ErrorBanner message={error} />
          <SuccessBanner message={success} />

          <TextField label="Full name" value={fullName} onChangeText={setFullName} />
          <TextField
            label="Mobile number"
            value={mobileNumber}
            onChangeText={setMobileNumber}
            keyboardType="phone-pad"
            placeholder="+91 98765 43210"
          />

          <Button
            label="Save changes"
            loading={updateMutation.isPending}
            onPress={() =>
              updateMutation.mutate({
                full_name: fullName.trim(),
                mobile_number: mobileNumber.trim(),
              })
            }
          />
        </Card>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Notifications ({notifications.length})</Text>
          {notifications.some((n) => !n.is_read) ? (
            <Pressable style={styles.markAllBtn} onPress={() => readAllMutation.mutate()}>
              <CheckCheck size={14} color={colors.primary} />
              <Text style={styles.markAllText}>Mark all read</Text>
            </Pressable>
          ) : null}
        </View>

        {notifications.length === 0 ? (
          <Card style={{ marginBottom: spacing.lg }}>
            <Text style={styles.muted}>No notifications yet.</Text>
          </Card>
        ) : (
          notifications.slice(0, 10).map((item) => (
            <Pressable
              key={item.id}
              onPress={() => {
                if (!item.is_read) readOneMutation.mutate(item.id);
                if (item.order) router.push(`/orders/${item.order}`);
              }}
              style={{ marginBottom: spacing.sm }}
            >
              <Card style={[styles.notifCard, !item.is_read && styles.notifUnread]}>
                <Text style={styles.notifTitle}>{item.title}</Text>
                <Text style={styles.notifBody}>{item.message}</Text>
                <Text style={styles.notifTime}>{formatDateTime(item.created_at)}</Text>
              </Card>
            </Pressable>
          ))
        )}

        <Card style={{ marginTop: spacing.md, marginBottom: spacing.lg, gap: 4 }}>
          <Text style={styles.envLabel}>API Endpoint</Text>
          <Text style={styles.envVal}>{apiBase}</Text>
        </Card>

        <Button
          label="Sign out"
          variant="danger"
          loading={signingOut}
          onPress={() => void handleSignOut()}
        />
        <View style={styles.signOutHint}>
          <LogOut size={12} color={colors.textLight} />
          <Text style={styles.mutedSmall}>Clears encrypted session tokens from this device</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: 40 },
  card: { marginBottom: spacing.xl },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: spacing.lg },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.sm,
  },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.text },
  markAllBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  markAllText: { fontSize: 12, fontWeight: "700", color: colors.primary },
  notifCard: { gap: 3 },
  notifUnread: { borderColor: colors.primaryBorder, backgroundColor: "#F8FCF9" },
  notifTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
  notifBody: { fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
  notifTime: { fontSize: 11, color: colors.textLight, marginTop: 2 },
  muted: { fontSize: 13, color: colors.textMuted },
  envLabel: { fontSize: 11, fontWeight: "700", color: colors.textMuted, textTransform: "uppercase" },
  envVal: { fontSize: 12, color: colors.textSecondary },
  signOutHint: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 10,
  },
  mutedSmall: { fontSize: 11, color: colors.textLight },
});
