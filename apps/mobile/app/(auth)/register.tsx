import { Link, router } from "expo-router";
import { Check, Eye, EyeOff, Leaf } from "lucide-react-native";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  AuthApiError,
  checkPasswordStrength,
  isValidMobileNumber,
  registerMobile,
  type AccountType,
} from "../../src/auth";
import {
  BrandMark,
  Button,
  Card,
  ChipRow,
  ErrorBanner,
  SuccessBanner,
  TextField,
} from "../../src/components/ui";
import { spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";

const ACCOUNT_TYPES: { value: AccountType; label: string }[] = [
  { value: "farmer", label: "Farmer" },
  { value: "farm_manager", label: "Farm Manager" },
  { value: "agricultural_business", label: "Agri Business" },
];

export default function RegisterScreen() {
  const { colors } = useTheme();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [country, setCountry] = useState("India");
  const [stateName, setStateName] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("farmer");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [successDetail, setSuccessDetail] = useState("");
  const [busy, setBusy] = useState(false);

  const pwChecks = checkPasswordStrength(password);

  function validate(): boolean {
    const nextErrors: Record<string, string> = {};
    if (!fullName.trim()) nextErrors.full_name = "Full name is required.";
    if (!email.trim() || !email.includes("@")) nextErrors.email = "Enter a valid email address.";
    if (!isValidMobileNumber(mobileNumber)) {
      nextErrors.mobile_number = "Enter a valid phone number with country code (e.g. +919876543210).";
    }
    if (!pwChecks.valid) {
      nextErrors.password =
        "Use 12+ characters with uppercase, lowercase, number, and symbol.";
    }
    if (password !== passwordConfirmation) {
      nextErrors.password_confirmation = "Passwords do not match.";
    }
    if (!country.trim()) nextErrors.country = "Country is required.";
    if (!stateName.trim()) nextErrors.state = "State / region is required.";
    if (!termsAccepted) {
      nextErrors.terms_accepted = "You must accept the Terms and Privacy Policy to register.";
    }
    setFieldErrors(nextErrors);
    const first = Object.values(nextErrors)[0] ?? "";
    setError(first);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit() {
    setError("");
    setFieldErrors({});
    if (!validate()) return;

    setBusy(true);
    try {
      const res = await registerMobile({
        full_name: fullName,
        email,
        mobile_number: mobileNumber,
        password,
        password_confirmation: passwordConfirmation,
        country,
        state: stateName,
        account_type: accountType,
        terms_accepted: termsAccepted,
      });
      setSuccessDetail(res.detail);
    } catch (reason) {
      if (reason instanceof AuthApiError) {
        const mapped: Record<string, string> = {};
        for (const [key, msgs] of Object.entries(reason.fields)) {
          if (msgs[0]) mapped[key] = msgs[0];
        }
        setFieldErrors(mapped);
        setError(reason.message);
      } else {
        setError(reason instanceof Error ? reason.message : "Unable to create account.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (successDetail) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Card style={styles.card}>
            <BrandMark />
            <View style={[styles.successIcon, { backgroundColor: colors.successSoft }]}>
              <Leaf size={22} color={colors.success} />
            </View>
            <Text style={[styles.heading, { color: colors.text }]}>Check your inbox</Text>
            <Text style={[styles.description, { color: colors.textMuted, marginBottom: spacing.lg }]}>
              Verify your email address before signing in.
            </Text>
            <SuccessBanner message={successDetail} />
            <Button
              label="Enter verification token"
              onPress={() =>
                router.replace({
                  pathname: "/(auth)/verify-email",
                  params: { email: email.trim().toLowerCase() },
                })
              }
              style={{ marginBottom: spacing.sm }}
            />
            <Button
              label="Go to sign in"
              variant="secondary"
              onPress={() => router.replace("/(auth)/login")}
            />
          </Card>
        </ScrollView>
      </SafeAreaView>
    );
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
            <Text style={[styles.eyebrow, { color: colors.textMuted }]}>START GROWING</Text>
            <Text style={[styles.heading, { color: colors.text }]}>Create your account</Text>
            <Text style={[styles.description, { color: colors.textMuted }]}>
              Set up your AgriNest workspace in a few quick steps.
            </Text>

            <ErrorBanner message={error} />

            <TextField
              label="Full name"
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
              placeholder="Ravi Kumar"
              error={fieldErrors.full_name}
            />
            <TextField
              label="Email address"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              placeholder="you@yourfarm.com"
              error={fieldErrors.email}
            />
            <TextField
              label="Mobile number (with country code)"
              value={mobileNumber}
              onChangeText={setMobileNumber}
              keyboardType="phone-pad"
              autoComplete="tel"
              placeholder="+91 98765 43210"
              error={fieldErrors.mobile_number}
            />

            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <TextField
                  label="Country"
                  value={country}
                  onChangeText={setCountry}
                  placeholder="India"
                  error={fieldErrors.country}
                />
              </View>
              <View style={{ flex: 1 }}>
                <TextField
                  label="State / Region"
                  value={stateName}
                  onChangeText={setStateName}
                  placeholder="Telangana"
                  error={fieldErrors.state}
                />
              </View>
            </View>

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Account type</Text>
            <View style={{ marginBottom: spacing.md }}>
              <ChipRow value={accountType} onChange={setAccountType} options={ACCOUNT_TYPES} />
            </View>

            <View style={styles.passwordWrap}>
              <TextField
                label="Password"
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
              <CheckItem ok={pwChecks.uppercase && pwChecks.lowercase} label="Uppercase & lowercase letters" />
              <CheckItem ok={pwChecks.number} label="At least one number" />
              <CheckItem ok={pwChecks.symbol} label="At least one symbol (e.g. !@#$)" />
            </View>

            <TextField
              label="Confirm password"
              value={passwordConfirmation}
              onChangeText={setPasswordConfirmation}
              secureTextEntry={!showPassword}
              placeholder="Re-enter password"
              error={fieldErrors.password_confirmation}
            />

            <View style={styles.termsRow}>
              <Switch
                value={termsAccepted}
                onValueChange={setTermsAccepted}
                trackColor={{ true: colors.primary, false: colors.borderStrong }}
              />
              <Text style={{ flex: 1, fontSize: 12, color: colors.textSecondary, lineHeight: 17 }}>
                I agree to AgriNest&apos;s Terms of Service and Privacy Policy.
              </Text>
            </View>
            {fieldErrors.terms_accepted ? (
              <Text style={{ color: colors.danger, fontSize: 12, marginBottom: spacing.md }}>
                {fieldErrors.terms_accepted}
              </Text>
            ) : null}

            <Button
              label="Create account"
              onPress={() => void handleSubmit()}
              loading={busy}
            />

            <View style={[styles.footerRow, { borderTopColor: colors.border }]}>
              <Text style={{ color: colors.textMuted, fontSize: 13 }}>Already have an account? </Text>
              <Link href="/(auth)/login" style={{ color: colors.primary, fontSize: 13, fontWeight: "700" }}>
                Sign in
              </Link>
            </View>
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
  row: { flexDirection: "row", gap: spacing.sm },
  fieldLabel: { fontSize: 12, fontWeight: "600", marginBottom: 6 },
  passwordWrap: { position: "relative" },
  eyeBtn: { position: "absolute", right: 12, top: 35, padding: 4 },
  checksBox: {
    borderRadius: 10,
    padding: 10,
    gap: 4,
    marginBottom: spacing.md,
  },
  checkItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  termsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: spacing.md,
  },
  successIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xl,
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: spacing.xl,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
  },
});
