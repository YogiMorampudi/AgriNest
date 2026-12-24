import { Link, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { resendVerificationMobile, verifyEmailMobile } from "../../src/auth";
import { BrandMark, Button, Card, ErrorBanner, SuccessBanner, TextField } from "../../src/components/ui";
import { spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";

function extractToken(raw: string): string {
  const trimmed = raw.trim();
  const idx = trimmed.indexOf("token=");
  if (idx === -1) return trimmed;
  const after = trimmed.slice(idx + 6).split("&")[0];
  return decodeURIComponent(after);
}

export default function VerifyEmailScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ email?: string; token?: string }>();
  const [token, setToken] = useState(params.token ?? "");
  const [email, setEmail] = useState(params.email ?? "");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleVerify() {
    const extracted = extractToken(token);
    if (!extracted) {
      setError("Paste the verification token or link from your email.");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const res = await verifyEmailMobile(extracted);
      setSuccess(res.detail);
      setVerified(true);
      setToken("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to verify email.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResend() {
    if (!email.trim() || !email.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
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
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Card style={styles.card}>
            <BrandMark />
            <Text style={[styles.eyebrow, { color: colors.textMuted }]}>EMAIL VERIFICATION</Text>
            <Text style={[styles.heading, { color: colors.text }]}>Verify your email</Text>
            <Text style={[styles.description, { color: colors.textMuted }]}>
              Paste the verification link or token from your email, or request a new verification link below.
            </Text>

            <ErrorBanner message={error} />
            <SuccessBanner message={success} />

            {verified ? (
              <Button
                label="Continue to sign in"
                onPress={() => router.replace("/(auth)/login")}
              />
            ) : (
              <>
                <TextField
                  label="Verification link or token"
                  value={token}
                  onChangeText={setToken}
                  autoCapitalize="none"
                  placeholder="Paste link or token here"
                />
                <Button
                  label="Verify email"
                  onPress={() => void handleVerify()}
                  loading={busy}
                  disabled={!token.trim()}
                />

                <View style={[styles.divider, { backgroundColor: colors.border }]} />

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
              </>
            )}

            <View style={styles.footerRow}>
              <Link href="/(auth)/login" style={{ color: colors.primary, fontSize: 13, fontWeight: "700" }}>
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
  safe: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: "center", padding: spacing.xl },
  card: { padding: spacing.xxl },
  eyebrow: {
    marginTop: spacing.xl,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  heading: {
    marginTop: 8,
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.6,
  },
  description: {
    marginTop: 6,
    marginBottom: spacing.xl,
    fontSize: 13,
    lineHeight: 20,
  },
  divider: { height: 1, marginVertical: spacing.xl },
  footerRow: { alignItems: "center", marginTop: spacing.xl },
});
