import { Link, router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { signInMobile } from "../../src/auth";
import { useAuth } from "../../src/auth-context";
import { BrandMark, Button, Card, ErrorBanner, TextField } from "../../src/components/ui";
import { colors, spacing } from "../../src/theme";

export default function LoginScreen() {
  const { setProfile } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit() {
    setBusy(true);
    setError("");
    try {
      const profile = await signInMobile(email.trim().toLowerCase(), password);
      setProfile(profile);
      router.replace("/(tabs)");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to sign in.");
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
          <View style={styles.glow} />
          <Card style={styles.card}>
            <BrandMark />
            <Text style={styles.eyebrow}>WELCOME BACK</Text>
            <Text style={styles.heading}>Sign in to AgriNest</Text>
            <Text style={styles.description}>
              Manage your farms, track crops, browse produce, and handle orders from anywhere.
            </Text>

            <ErrorBanner message={error} />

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
              autoComplete="password"
              placeholder="Your password"
            />

            <Button
              label="Sign in"
              onPress={() => void handleSubmit()}
              loading={busy}
              disabled={!email.trim() || !password}
              style={{ marginTop: spacing.xs }}
            />

            <View style={styles.links}>
              <Link href="/(auth)/forgot-password" style={styles.linkText}>
                Forgot password?
              </Link>
              <Link href="/(auth)/verify-email" style={styles.linkText}>
                Verify email
              </Link>
            </View>

            <View style={styles.footerRow}>
              <Text style={styles.footerMuted}>New to AgriNest? </Text>
              <Link href="/(auth)/register" style={styles.footerLink}>
                Create account
              </Link>
            </View>
          </Card>
          <Text style={styles.footnote}>Secure sessions are encrypted on this device only.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, justifyContent: "center", padding: spacing.xl },
  glow: {
    position: "absolute",
    top: 40,
    right: -60,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: "#DCEEDF",
  },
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
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.7,
  },
  description: {
    marginTop: 6,
    marginBottom: spacing.xl,
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 20,
  },
  links: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: spacing.lg,
  },
  linkText: { color: colors.primary, fontSize: 13, fontWeight: "600" },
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
  footnote: {
    marginTop: spacing.lg,
    color: colors.textLight,
    fontSize: 11,
    textAlign: "center",
  },
});
