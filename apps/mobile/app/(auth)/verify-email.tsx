import { Link, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { resendVerificationMobile, verifyEmailMobile } from "../../src/auth";
import { BrandMark, Button, Card, ErrorBanner, SuccessBanner, TextField } from "../../src/components/ui";
import { colors, spacing } from "../../src/theme";

export default function VerifyEmailScreen() {
  const params = useLocalSearchParams<{ email?: string; token?: string }>();
  const [token, setToken] = useState(params.token ?? "");
  const [email, setEmail] = useState(params.email ?? "");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleVerify() {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const res = await verifyEmailMobile(token);
      setSuccess(res.detail);
      setToken("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to verify email.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResend() {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const res = await resendVerificationMobile(email);
      setSuccess(res.detail);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to resend link.");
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
            <Text style={styles.eyebrow}>EMAIL VERIFICATION</Text>
            <Text style={styles.heading}>Verify your email</Text>
            <Text style={styles.description}>
              Paste the verification token from your email, or request a new verification link below.
            </Text>

            <ErrorBanner message={error} />
            <SuccessBanner message={success} />

            <TextField
              label="Verification token"
              value={token}
              onChangeText={setToken}
              autoCapitalize="none"
              placeholder="Paste token here"
            />
            <Button
              label="Verify email"
              onPress={() => void handleVerify()}
              loading={busy}
              disabled={!token.trim()}
            />

            <View style={styles.divider} />

            <TextField
              label="Need a new link? Enter your email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="you@yourfarm.com"
            />
            <Button
              label="Resend verification email"
              variant="secondary"
              onPress={() => void handleResend()}
              loading={busy}
              disabled={!email.trim()}
            />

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
    marginBottom: spacing.xl,
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 20,
  },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xl },
  footerRow: { alignItems: "center", marginTop: spacing.xl },
  footerLink: { color: colors.primary, fontSize: 13, fontWeight: "700" },
});
