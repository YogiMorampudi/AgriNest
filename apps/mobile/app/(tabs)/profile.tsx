import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  BarChart3,
  Bell,
  BellRing,
  ChevronRight,
  FileText,
  KeyRound,
  LogOut,
  MessageSquare,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
  X,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { listNotificationsFeed } from "../../src/api";
import { apiBase, deleteAccountMobile, forgotPasswordMobile, updateProfileMobile } from "../../src/auth";
import { useAuth } from "../../src/auth-context";
import { useCart } from "../../src/cart-context";
import { registerMobilePushNotifications, unregisterCurrentPushToken } from "../../src/notifications";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  ScreenHeader,
  SuccessBanner,
  TextField,
} from "../../src/components/ui";
import { humanize } from "../../src/format";
import { radius, spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";

export default function ProfileTab() {
  const qc = useQueryClient();
  const { profile, setProfile, signOut } = useAuth();
  const { clearCart } = useCart();
  const { colors, isDark, toggleTheme } = useTheme();

  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [mobileNumber, setMobileNumber] = useState(profile?.mobile_number ?? "");
  const [country, setCountry] = useState(profile?.country ?? "");
  const [stateName, setStateName] = useState(profile?.state ?? "");
  const [upiId, setUpiId] = useState(profile?.upi_id ?? "");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pushStatus, setPushStatus] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const [legalModal, setLegalModal] = useState<"terms" | "privacy" | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setFullName(profile?.full_name ?? "");
    setMobileNumber(profile?.mobile_number ?? "");
    setCountry(profile?.country ?? "");
    setStateName(profile?.state ?? "");
    setUpiId(profile?.upi_id ?? "");
  }, [profile]);

  const notifQuery = useQuery({ queryKey: ["notifications-feed"], queryFn: listNotificationsFeed });
  const notifications = notifQuery.data?.results ?? [];
  const unreadCount = notifQuery.data?.unread_count ?? 0;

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

  const resetPwdMutation = useMutation({
    mutationFn: () => forgotPasswordMobile(profile?.email ?? ""),
    onSuccess: (res) => {
      setSuccess(res.detail);
      setError("");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not send reset email."),
  });

  async function handleEnablePush() {
    setPushStatus("Requesting permission...");
    const res = await registerMobilePushNotifications();
    if (res.status === "granted") {
      setPushStatus("Push notifications active for this Android device.");
    } else if (res.status === "denied") {
      setPushStatus("Permission denied. Enable notifications in Android Settings.");
    } else {
      setPushStatus(res.reason || "Push tokens require a physical Android device with FCM configured.");
    }
  }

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

  async function handleDeleteAccount() {
    setDeleteError("");
    if (!deletePassword) {
      setDeleteError("Enter your current password to verify account deletion.");
      return;
    }
    if (deleteConfirm.trim().toUpperCase() !== "DELETE") {
      setDeleteError("Type DELETE in uppercase to confirm permanent account deletion.");
      return;
    }
    setDeleting(true);
    try {
      await unregisterCurrentPushToken().catch(() => undefined);
      await deleteAccountMobile(deletePassword, "DELETE");
      clearCart();
      qc.clear();
      setDeleteOpen(false);
      setProfile(null);
      router.replace("/(auth)/login");
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete account.");
    } finally {
      setDeleting(false);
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

        {/* Preferences & Workspace Links */}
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
            onPress={() => router.push("/notifications")}
            style={[styles.linkRow, { borderTopColor: colors.border }]}
          >
            <View style={styles.rowLeft}>
              <Bell size={18} color={colors.primary} />
              <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>
                Notifications
              </Text>
              {unreadCount > 0 ? (
                <Badge label={`${unreadCount} new`} bg={colors.dangerSoft} fg={colors.danger} />
              ) : (
                <Badge label={`${notifications.length}`} bg={colors.bgSubtle} fg={colors.textMuted} />
              )}
            </View>
            <ChevronRight size={18} color={colors.textLight} />
          </Pressable>

          <Pressable
            onPress={() => router.push("/enquiries")}
            style={[styles.linkRow, { borderTopColor: colors.border }]}
          >
            <View style={styles.rowLeft}>
              <MessageSquare size={18} color={colors.primary} />
              <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>
                Marketplace Enquiries
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textLight} />
          </Pressable>

          <Pressable
            onPress={() => router.push("/reports")}
            style={[styles.linkRow, { borderTopColor: colors.border }]}
          >
            <View style={styles.rowLeft}>
              <BarChart3 size={18} color={colors.primary} />
              <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>
                Sales &amp; Farm Reports
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textLight} />
          </Pressable>

          {profile?.role === "super_admin" ? (
            <Pressable
              onPress={() => router.push("/admin")}
              style={[styles.linkRow, { borderTopColor: colors.border }]}
            >
              <View style={styles.rowLeft}>
                <ShieldCheck size={18} color={colors.primary} />
                <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>
                  Admin &amp; Moderation
                </Text>
              </View>
              <ChevronRight size={18} color={colors.textLight} />
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => void handleEnablePush()}
            style={[styles.linkRow, { borderTopColor: colors.border }]}
          >
            <View style={styles.rowLeft}>
              <BellRing size={18} color={colors.primary} />
              <Text style={{ fontSize: 15, fontWeight: "700", color: colors.text }}>
                Enable Push Notifications
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textLight} />
          </Pressable>
          {pushStatus ? (
            <Text style={{ fontSize: 12, color: colors.primary, fontWeight: "600" }}>
              {pushStatus}
            </Text>
          ) : null}
        </Card>

        {/* Profile Form */}
        <Card style={{ marginBottom: spacing.lg }}>
          <View style={styles.badgeRow}>
            <Badge label={humanize(profile?.role)} bg={colors.primarySoft} fg={colors.primary} />
            {profile?.account_type ? (
              <Badge label={humanize(profile.account_type)} bg={colors.bgSubtle} fg={colors.textSecondary} />
            ) : null}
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
          <TextField
            label="Country"
            value={country}
            onChangeText={setCountry}
            placeholder="India"
          />
          <TextField
            label="State / Region"
            value={stateName}
            onChangeText={setStateName}
            placeholder="Telangana"
          />
          <TextField
            label="Seller UPI ID (optional)"
            value={upiId}
            onChangeText={setUpiId}
            autoCapitalize="none"
            placeholder="yourname@okicici or business@ybl"
          />
          <Button
            label="Save profile"
            loading={updateMutation.isPending}
            onPress={() =>
              updateMutation.mutate({
                full_name: fullName.trim(),
                mobile_number: mobileNumber.trim(),
                country: country.trim(),
                state: stateName.trim(),
                upi_id: upiId.trim().toLowerCase(),
              })
            }
          />
        </Card>

        {/* Security & Legal */}
        <Card style={{ marginBottom: spacing.lg, gap: 12 }}>
          <Pressable
            onPress={() => resetPwdMutation.mutate()}
            style={styles.rowBetween}
          >
            <View style={styles.rowLeft}>
              <KeyRound size={17} color={colors.primary} />
              <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }}>
                Send Password Reset Email
              </Text>
            </View>
            <ChevronRight size={17} color={colors.textLight} />
          </Pressable>
          <Pressable
            onPress={() => setLegalModal("terms")}
            style={[styles.linkRow, { borderTopColor: colors.border }]}
          >
            <View style={styles.rowLeft}>
              <FileText size={17} color={colors.primary} />
              <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }}>
                Terms of Service
              </Text>
            </View>
            <ChevronRight size={17} color={colors.textLight} />
          </Pressable>
          <Pressable
            onPress={() => setLegalModal("privacy")}
            style={[styles.linkRow, { borderTopColor: colors.border }]}
          >
            <View style={styles.rowLeft}>
              <FileText size={17} color={colors.primary} />
              <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }}>
                Privacy Notice
              </Text>
            </View>
            <ChevronRight size={17} color={colors.textLight} />
          </Pressable>
        </Card>

        <Card style={{ marginBottom: spacing.md, gap: 4 }}>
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

        <Card style={{ marginTop: spacing.xl, borderColor: colors.dangerSoft, gap: 10 }}>
          <View style={styles.rowLeft}>
            <Trash2 size={17} color={colors.danger} />
            <Text style={{ fontSize: 14, fontWeight: "800", color: colors.danger }}>
              Permanent Account Deletion
            </Text>
          </View>
          <Text style={{ fontSize: 12, color: colors.textMuted, lineHeight: 18 }}>
            Permanently remove your profile PII (name, email, phone, location), credentials, push tokens,
            notifications, bookmarks, and solo listings/farms. Counterparty order history remains anonymized
            for accounting integrity.
          </Text>
          <Button
            label="Delete account"
            variant="ghost"
            compact
            onPress={() => {
              setDeletePassword("");
              setDeleteConfirm("");
              setDeleteError("");
              setDeleteOpen(true);
            }}
          />
        </Card>
      </ScrollView>

      {/* Account Deletion Modal */}
      <Modal visible={deleteOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: colors.bg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.danger }]}>Delete AgriNest Account</Text>
              <Pressable onPress={() => setDeleteOpen(false)}>
                <X size={20} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <ErrorBanner message={deleteError} />
              <Text style={[styles.legalBody, { color: colors.textSecondary }]}>
                This immediately disables sign-in, revokes all active tokens, removes personal contact
                info, push tokens, bookmarks, and unpublished/un-ordered listings, and cancels open
                pending requests.
              </Text>
              <TextField
                label="Current password"
                value={deletePassword}
                onChangeText={setDeletePassword}
                secureTextEntry
                placeholder="Enter your password"
              />
              <TextField
                label='Type "DELETE" to confirm'
                value={deleteConfirm}
                onChangeText={setDeleteConfirm}
                autoCapitalize="characters"
                placeholder="DELETE"
              />
              <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs }}>
                <Button
                  label="Permanently Delete"
                  variant="danger"
                  loading={deleting}
                  disabled={!deletePassword || deleteConfirm.trim().toUpperCase() !== "DELETE"}
                  onPress={() => void handleDeleteAccount()}
                  style={{ flex: 1 }}
                />
                <Button label="Cancel" variant="secondary" compact onPress={() => setDeleteOpen(false)} />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Terms / Privacy Modal */}
      <Modal visible={legalModal !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: colors.bg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {legalModal === "terms" ? "Terms of Service" : "Privacy Notice"}
              </Text>
              <Pressable onPress={() => setLegalModal(null)}>
                <X size={20} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView style={{ gap: 10 }}>
              {legalModal === "terms" ? (
                <>
                  <Text style={[styles.legalBody, { color: colors.textSecondary }]}>
                    AgriNest provides tools for organizing farm operations and direct produce marketplace trading. You are responsible for keeping your credentials secure and for the accuracy of records, listings, and payment details submitted.
                  </Text>
                  <Text style={[styles.legalBody, { color: colors.textSecondary }]}>
                    Online UPI payments stay Pending until confirmed by server verification. Do not misuse the service or attempt unauthorized access to another user&apos;s records.
                  </Text>
                  <Button
                    label="Open Full Terms Online"
                    variant="secondary"
                    compact
                    onPress={() => void Linking.openURL("https://agrinest-web.onrender.com/terms")}
                  />
                </>
              ) : (
                <>
                  <Text style={[styles.legalBody, { color: colors.textSecondary }]}>
                    Account details including your name, email, phone number, country, state, and optional seller UPI ID are used strictly to authenticate sessions, run farm/marketplace workflows, and verify order payments.
                  </Text>
                  <Text style={[styles.legalBody, { color: colors.textSecondary }]}>
                    Camera, foreground location, and notification permissions are optional and used only for photo uploads, nearby produce discovery/pickup navigation, and order alerts. You can delete your account anytime in Settings or online.
                  </Text>
                  <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
                    <Button
                      label="Full Privacy Policy"
                      variant="secondary"
                      compact
                      onPress={() => void Linking.openURL("https://agrinest-web.onrender.com/privacy")}
                      style={{ flex: 1 }}
                    />
                    <Button
                      label="Web Deletion Portal"
                      variant="ghost"
                      compact
                      onPress={() => void Linking.openURL("https://agrinest-web.onrender.com/delete-account")}
                      style={{ flex: 1 }}
                    />
                  </View>
                </>
              )}
              <Button label="Close" onPress={() => setLegalModal(null)} style={{ marginTop: spacing.md }} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.lg, paddingBottom: 40 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rowLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  linkRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 12, borderTopWidth: 1 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: spacing.lg },
  signOutHint: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 10 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  modalSheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.xl,
    maxHeight: "80%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.md,
  },
  modalTitle: { fontSize: 19, fontWeight: "800" },
  legalBody: { fontSize: 13, lineHeight: 20, marginBottom: 12 },
});
