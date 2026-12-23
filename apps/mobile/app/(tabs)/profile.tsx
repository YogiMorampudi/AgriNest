import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { BarChart3, CheckCheck, ChevronRight, LogOut, Moon, Sun } from "lucide-react-native";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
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
import { spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";

export default function ProfileTab() {
  const qc = useQueryClient();
  const { profile, setProfile, signOut } = useAuth();
  const { colors, isDark, toggleTheme } = useTheme();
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
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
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
        <ScreenHeader eyebrow="ACCOUNT & PREFERENCES" title="Settings" subtitle={profile?.email ?? ""} />

        {/* Appearance & Reports */}
        <Card style={{ marginBottom: spacing.lg, gap: 14 }}>
          <View style={styles.rowBetween}>
            <View style={styles.rowLeft}>
              {isDark ? <Moon size={18} color={colors.primary} /> : <Sun size={18} color={colors.primary} />}
              <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>
                Dark Mode
              </Text>
            </View>
            <Switch
              value={isDark}
              onValueChange={toggleTheme}
              trackColor={{ true: colors.primary, false: colors.borderStrong }}
            />
          </View>
          <Pressable
            onPress={() => router.push("/reports")}
            style={[styles.linkRow, { borderTopColor: colors.border }]}
          >
            <View style={styles.rowLeft}>
              <BarChart3 size={18} color={colors.primary} />
              <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>
                Sales & Farm Reports
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textLight} />
          </Pressable>
        </Card>

        {/* Profile Form */}
        <Card style={{ marginBottom: spacing.lg }}>
          <View style={styles.badgeRow}>
            <Badge label={humanize(profile?.role)} bg={colors.primarySoft} fg={colors.primary} />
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
            label="Save profile"
            loading={updateMutation.isPending}
            onPress={() =>
              updateMutation.mutate({
                full_name: fullName.trim(),
                mobile_number: mobileNumber.trim(),
              })
            }
          />
        </Card>

        {/* Notifications */}
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Notifications ({notifications.length})
          </Text>
          {notifications.some((n) => !n.is_read) ? (
            <Pressable style={styles.rowLeft} onPress={() => readAllMutation.mutate()}>
              <CheckCheck size={14} color={colors.primary} />
              <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary }}>Mark all read</Text>
            </Pressable>
          ) : null}
        </View>
        {notifications.length === 0 ? (
          <Card style={{ marginBottom: spacing.lg }}>
            <Text style={{ fontSize: 13, color: colors.textMuted }}>No notifications yet.</Text>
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
              <Card
                style={[
                  { gap: 3 },
                  !item.is_read && { borderColor: colors.primaryBorder },
                ]}
              >
                <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }}>{item.title}</Text>
                <Text style={{ fontSize: 12, color: colors.textSecondary, lineHeight: 18 }}>{item.message}</Text>
                <Text style={{ fontSize: 11, color: colors.textLight }}>{formatDateTime(item.created_at)}</Text>
              </Card>
            </Pressable>
          ))
        )}

        <Card style={{ marginVertical: spacing.md, gap: 4 }}>
          <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textMuted, textTransform: "uppercase" }}>
            Connected API
          </Text>
          <Text style={{ fontSize: 12, color: colors.textSecondary }}>{apiBase}</Text>
        </Card>

        <Button label="Sign out" variant="danger" loading={signingOut} onPress={() => void handleSignOut()} />
        <View style={styles.signOutHint}>
          <LogOut size={12} color={colors.textLight} />
          <Text style={{ fontSize: 11, color: colors.textLight }}>
            Clears encrypted session tokens from this device
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.lg, paddingBottom: 40 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  rowLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  linkRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 12, borderTopWidth: 1 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: spacing.lg },
  sectionTitle: { fontSize: 15, fontWeight: "700" },
  signOutHint: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 10 },
});
