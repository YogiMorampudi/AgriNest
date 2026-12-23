import { Link } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { forgotPasswordMobile, resetPasswordMobile } from "../../src/auth";
import {
  BrandMark,
  Button,
  Card,
  ErrorBanner,
  SegmentedControl,
  SuccessBanner,
  TextField,
} from "../../src/components/ui";
import { colors, spacing } from "../../src/theme";

export default function ForgotPasswordScreen() {
  const [mode, setMode] = useState<"request" | "reset">("request");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleRequest() {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const res = await forgotPasswordMobile(email);
      setSuccess(res.detail);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to send reset link.");
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    setError("");
    setSuccess("");
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await resetPasswordMobile({
        token,
        password,
        password_confirm: confirm,
      });
      setSuccess(res.detail);
      setToken("");
      setPassword("");
      setConfirm("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to reset password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Card style={styles.card}>
            <BrandMark />
            <Text style={styles.eyebrow}>ACCOUNT RECOVERY</Text>
            <Text style={styles.heading}>Reset your password</Text>
            <Text style={styles.description}>
              Request a password-reset link or apply a token you already received.
            </Text>

            <View style={{ marginBottom: spacing.lg }}>
              <SegmentedControl
                value={mode}
                onChange={(next) => {
                  setMode(next);
                  setError("");
                  setSuccess("");
                }}
                options={[
                  { value: "request", label: "Send link" },
                  { value: "reset", label: "Enter token" },
                ]}
              />
            </View>

            <ErrorBanner message={error} />
            <SuccessBanner message={success} />

            {mode === "request" ? (
              <>
                <TextField
                  label="Email address"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="you@yourfarm.com"
                />
                <Button
                  label="Send reset link"
                  onPress={() => void handleRequest()}
                  loading={busy}
                  disabled={!email.trim()}
                />
              </>
            ) : (
              <>
                <TextField
                  label="Reset token"
                  value={token}
                  onChangeText={setToken}
                  autoCapitalize="none"
                  placeholder="Paste reset token"
                />
                <TextField
                  label="New password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  placeholder="At least 8 characters"
                />
                <TextField
                  label="Confirm new password"
                  value={confirm}
                  onChangeText={setConfirm}
                  secureTextEntry
                  placeholder="Re-enter password"
                />
                <Button
                  label="Update password"
                  onPress={() => void handleReset()}
                  loading={busy}
                  disabled={!token.trim() || !password || !confirm}
                />
              </>
            )}

            <View style={styles.footerRow}>
              <Link href="/(auth)/login" style={styles.footerLink}>
                ← Back to sign in
              </Link>
            </View>
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, justifyContent: "center", padding: spacing.xl },
  card: { padding: spacing.xxl },
  eyebrow: {
    marginTop: spacing.xl,
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  heading: {
    marginTop: 8,
    color: colors.text,
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.6,
  },
  description: {
    marginTop: 6,
    marginBottom: spacing.lg,
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 20,
  },
  footerRow: { alignItems: "center", marginTop: spacing.xl },
  footerLink: { color: colors.primary, fontSize: 13, fontWeight: "700" },
});
