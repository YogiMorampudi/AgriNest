import { useQueryClient } from "@tanstack/react-query";
import { Link, router } from "expo-router";
import { Eye, EyeOff } from "lucide-react-native";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AuthApiError, signInMobile } from "../../src/auth";
import { useAuth } from "../../src/auth-context";
import { BrandMark, Button, Card, ErrorBanner, TextField } from "../../src/components/ui";
import { spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";

export default function LoginScreen() {
  const qc = useQueryClient();
  const { setProfile } = useAuth();
  const { colors } = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSubmit() {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError("Enter both your email address and password.");
      return;
    }
    setBusy(true);
    setError("");
    setVerificationRequired(false);
    try {
      const profile = await signInMobile(cleanEmail, password);
      qc.clear();
      setProfile(profile);
      router.replace("/(tabs)");
    } catch (reason) {
      if (reason instanceof AuthApiError && reason.status === 403) {
        setVerificationRequired(true);
      }
      setError(reason instanceof Error ? reason.message : "Unable to sign in.");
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
          <View style={[styles.glow, { backgroundColor: colors.primarySoft }]} />
          <Card style={styles.card}>
            <BrandMark />
            <Text style={[styles.eyebrow, { color: colors.textMuted }]}>WELCOME BACK</Text>
            <Text style={[styles.heading, { color: colors.text }]}>Sign in to AgriNest</Text>
            <Text style={[styles.description, { color: colors.textMuted }]}>
              Manage your farms, track crops, browse produce, and handle orders from anywhere.
            </Text>

            <ErrorBanner message={error} />

            {verificationRequired ? (
              <Button
                label="Verify or resend verification email"
                variant="secondary"
                compact
                onPress={() =>
                  router.push({
                    pathname: "/(auth)/verify-email",
                    params: { email: email.trim().toLowerCase() },
                  })
                }
                style={{ marginBottom: spacing.md }}
              />
            ) : null}

            <TextField
              label="Email address"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              placeholder="you@yourfarm.com"
            />

            <View style={styles.passwordWrap}>
              <TextField
                label="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoComplete="password"
                placeholder="Your password"
                style={{ paddingRight: 44 }}
              />
              <Pressable
                onPress={() => setShowPassword((prev) => !prev)}
                style={styles.eyeBtn}
                accessibilityLabel={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff size={18} color={colors.textMuted} />
                ) : (
                  <Eye size={18} color={colors.textMuted} />
                )}
              </Pressable>
            </View>

            <Button
              label="Sign in"
              onPress={() => void handleSubmit()}
              loading={busy}
              disabled={!email.trim() || !password}
              style={{ marginTop: spacing.xs }}
            />

            <View style={styles.links}>
              <Link href="/(auth)/forgot-password" style={[styles.linkText, { color: colors.primary }]}>
                Forgot password?
              </Link>
              <Link href="/(auth)/verify-email" style={[styles.linkText, { color: colors.primary }]}>
                Verify email
              </Link>
            </View>

            <View style={[styles.footerRow, { borderTopColor: colors.border }]}>
              <Text style={{ color: colors.textMuted, fontSize: 13 }}>New to AgriNest? </Text>
              <Link href="/(auth)/register" style={{ color: colors.primary, fontSize: 13, fontWeight: "700" }}>
                Create account
              </Link>
            </View>
          </Card>
          <Text style={[styles.footnote, { color: colors.textLight }]}>
            Secure sessions are encrypted on this device only.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: "center", padding: spacing.xl },
  glow: {
    position: "absolute",
    top: 40,
    right: -60,
    width: 240,
    height: 240,
    borderRadius: 120,
  },
  card: { padding: spacing.xxl },
  eyebrow: {
    marginTop: spacing.xl,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  heading: {
    marginTop: 8,
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.7,
  },
  description: {
    marginTop: 6,
    marginBottom: spacing.xl,
    fontSize: 13,
    lineHeight: 20,
  },
  passwordWrap: { position: "relative" },
  eyeBtn: { position: "absolute", right: 12, top: 35, padding: 4 },
  links: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: spacing.lg,
  },
  linkText: { fontSize: 13, fontWeight: "600" },
  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: spacing.xl,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
  },
  footnote: {
    marginTop: spacing.lg,
    fontSize: 11,
    textAlign: "center",
  },
});
