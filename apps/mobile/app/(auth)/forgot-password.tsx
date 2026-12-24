import { Link, router, useLocalSearchParams } from "expo-router";
import { Check, Eye, EyeOff } from "lucide-react-native";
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
import {
  AuthApiError,
  checkPasswordStrength,
  forgotPasswordMobile,
  resetPasswordMobile,
} from "../../src/auth";
import {
  BrandMark,
  Button,
  Card,
  ErrorBanner,
  SegmentedControl,
  SuccessBanner,
  TextField,
} from "../../src/components/ui";
import { spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";

function parseResetUrl(raw: string): { uid?: string; token?: string } {
  const trimmed = raw.trim();
  const queryStart = trimmed.indexOf("?");
  if (queryStart === -1) return {};
  const query = trimmed.slice(queryStart + 1);
  const out: { uid?: string; token?: string } = {};
  for (const part of query.split("&")) {
    const [k, v = ""] = part.split("=");
    if (k === "uid") out.uid = decodeURIComponent(v);
    if (k === "token") out.token = decodeURIComponent(v);
  }
  return out;
}

export default function ForgotPasswordScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ uid?: string; token?: string }>();
  const [mode, setMode] = useState<"request" | "reset">(
    params.uid || params.token ? "reset" : "request",
  );
  const [email, setEmail] = useState("");
  const [resetLinkInput, setResetLinkInput] = useState("");
  const [uid, setUid] = useState(params.uid ?? "");
  const [token, setToken] = useState(params.token ?? "");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState("");
  const [resetComplete, setResetComplete] = useState(false);
  const [busy, setBusy] = useState(false);

  const pwChecks = checkPasswordStrength(password);

  function handleLinkPaste(value: string) {
    setResetLinkInput(value);
    const parsed = parseResetUrl(value);
    if (parsed.uid) setUid(parsed.uid);
    if (parsed.token) setToken(parsed.token);
  }

  async function handleRequest() {
    if (!email.trim() || !email.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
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
    setFieldErrors({});
    setSuccess("");

    const nextErrors: Record<string, string> = {};
    if (!uid.trim()) nextErrors.uid = "User ID (uid) from the reset link is required.";
    if (!token.trim()) nextErrors.token = "Reset token is required.";
    if (!pwChecks.valid) {
      nextErrors.password =
        "Use 12+ characters with uppercase, lowercase, number, and symbol.";
    }
    if (password !== passwordConfirmation) {
      nextErrors.password_confirmation = "Passwords do not match.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError(Object.values(nextErrors)[0]);
      return;
    }

    setBusy(true);
    try {
      const res = await resetPasswordMobile({
        uid,
        token,
        password,
        password_confirmation: passwordConfirmation,
      });
      setSuccess(res.detail);
      setResetComplete(true);
      setUid("");
      setToken("");
      setResetLinkInput("");
      setPassword("");
      setPasswordConfirmation("");
    } catch (reason) {
      if (reason instanceof AuthApiError) {
        const mapped: Record<string, string> = {};
        for (const [k, msgs] of Object.entries(reason.fields)) {
          if (msgs[0]) mapped[k] = msgs[0];
        }
        setFieldErrors(mapped);
        setError(reason.message);
      } else {
        setError(reason instanceof Error ? reason.message : "Unable to reset password.");
      }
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
            <Text style={[styles.eyebrow, { color: colors.textMuted }]}>ACCOUNT RECOVERY</Text>
            <Text style={[styles.heading, { color: colors.text }]}>
              {resetComplete ? "Password updated" : "Reset your password"}
            </Text>
            <Text style={[styles.description, { color: colors.textMuted }]}>
              Request a password-reset link or apply the reset link/credentials from your email.
            </Text>

            {resetComplete ? (
              <>
                <SuccessBanner message={success} />
                <Button
                  label="Continue to sign in"
                  onPress={() => router.replace("/(auth)/login")}
                />
              </>
            ) : (
              <>
                <View style={{ marginBottom: spacing.lg }}>
                  <SegmentedControl
                    value={mode}
                    onChange={(next) => {
                      setMode(next);
                      setError("");
                      setFieldErrors({});
                      setSuccess("");
                    }}
                    options={[
                      { value: "request", label: "Send link" },
                      { value: "reset", label: "Reset password" },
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
                    {success ? (
                      <Button
                        label="I have the reset link"
                        variant="secondary"
                        onPress={() => {
                          setMode("reset");
                          setSuccess("");
                        }}
                        style={{ marginTop: spacing.sm }}
                      />
                    ) : null}
                  </>
                ) : (
                  <>
                    <TextField
                      label="Paste full reset link (auto-fills uid & token)"
                      value={resetLinkInput}
                      onChangeText={handleLinkPaste}
                      autoCapitalize="none"
                      placeholder="https://.../reset-password?uid=...&token=..."
                    />
                    <TextField
                      label="User ID (uid)"
                      value={uid}
                      onChangeText={setUid}
                      autoCapitalize="none"
                      placeholder="uid from reset link"
                      error={fieldErrors.uid}
                    />
                    <TextField
                      label="Reset token"
                      value={token}
                      onChangeText={setToken}
                      autoCapitalize="none"
                      placeholder="token from reset link"
                      error={fieldErrors.token}
                    />
                    <View style={styles.passwordWrap}>
                      <TextField
                        label="New password"
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry={!showPassword}
                        placeholder="At least 12 characters"
                        error={fieldErrors.password}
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
                    <View style={[styles.checksBox, { backgroundColor: colors.bgSubtle }]}>
                      <CheckItem ok={pwChecks.minLength} label="At least 12 characters" />
                      <CheckItem
                        ok={pwChecks.uppercase && pwChecks.lowercase}
                        label="Uppercase & lowercase letters"
                      />
                      <CheckItem ok={pwChecks.number} label="At least one number" />
                      <CheckItem ok={pwChecks.symbol} label="At least one symbol (e.g. !@#$)" />
                    </View>
                    <TextField
                      label="Confirm new password"
                      value={passwordConfirmation}
                      onChangeText={setPasswordConfirmation}
                      secureTextEntry={!showPassword}
                      placeholder="Re-enter password"
                      error={fieldErrors.password_confirmation}
                    />
                    <Button
                      label="Update password"
                      onPress={() => void handleReset()}
                      loading={busy}
                      disabled={!uid.trim() || !token.trim() || !password || !passwordConfirmation}
                    />
                  </>
                )}

                <View style={styles.footerRow}>
                  <Link href="/(auth)/login" style={{ color: colors.primary, fontSize: 13, fontWeight: "700" }}>
                    ← Back to sign in
                  </Link>
                </View>
              </>
            )}
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function CheckItem({ ok, label }: { ok: boolean; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.checkItem}>
      <Check size={13} color={ok ? colors.success : colors.textLight} />
      <Text style={{ fontSize: 11, color: ok ? colors.success : colors.textMuted }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: "center", padding: spacing.lg },
  card: { padding: spacing.xl },
  eyebrow: {
    marginTop: spacing.lg,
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
    marginBottom: spacing.lg,
    fontSize: 13,
    lineHeight: 20,
  },
  passwordWrap: { position: "relative" },
  eyeBtn: { position: "absolute", right: 12, top: 35, padding: 4 },
  checksBox: {
    borderRadius: 10,
    padding: 10,
    gap: 4,
    marginBottom: spacing.md,
  },
  checkItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  footerRow: { alignItems: "center", marginTop: spacing.xl },
});
