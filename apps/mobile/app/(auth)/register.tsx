import { Link, router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { registerMobile } from "../../src/auth";
import { BrandMark, Button, Card, ErrorBanner, SuccessBanner, TextField } from "../../src/components/ui";
import { colors, spacing } from "../../src/theme";

export default function RegisterScreen() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit() {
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
      const res = await registerMobile({
        full_name: fullName,
        email,
        password,
        password_confirm: confirm,
      });
      setSuccess(res.detail);
      setTimeout(() => {
        router.replace({ pathname: "/(auth)/verify-email", params: { email: email.trim().toLowerCase() } });
      }, 900);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to create account.");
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
            <Text style={styles.eyebrow}>GET STARTED</Text>
            <Text style={styles.heading}>Create your account</Text>
            <Text style={styles.description}>
              Join AgriNest to manage farms, monitor crops, and trade fresh produce.
            </Text>

            <ErrorBanner message={error} />
            <SuccessBanner message={success} />

            <TextField
              label="Full name"
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
              placeholder="Ravi Kumar"
            />
            <TextField
              label="Email address"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              placeholder="you@yourfarm.com"
            />
            <TextField
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="At least 8 characters"
            />
            <TextField
              label="Confirm password"
              value={confirm}
              onChangeText={setConfirm}
              secureTextEntry
              placeholder="Re-enter password"
            />

            <Button
              label="Create account"
              onPress={() => void handleSubmit()}
              loading={busy}
              disabled={!fullName.trim() || !email.trim() || !password || !confirm}
            />

            <View style={styles.footerRow}>
              <Text style={styles.footerMuted}>Already have an account? </Text>
              <Link href="/(auth)/login" style={styles.footerLink}>
                Sign in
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
  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: spacing.xl,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerMuted: { color: colors.textMuted, fontSize: 13 },
  footerLink: { color: colors.primary, fontSize: 13, fontWeight: "700" },
});
