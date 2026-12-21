import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";

import {
  restoreMobileSession,
  signInMobile,
  signOutMobile,
  type MobileProfile,
} from "../src/auth";

export default function HomeScreen() {
  const [profile, setProfile] = useState<MobileProfile | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let active = true;
    void restoreMobileSession()
      .then((session) => { if (active) setProfile(session); })
      .catch(() => { if (active) setProfile(null); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      setProfile(await signInMobile(email.trim(), password));
      setPassword("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    setError("");
    try {
      await signOutMobile();
      setProfile(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to sign out.");
    } finally {
      setProfile(null);
      setBusy(false);
    }
  }

  return (
    <View style={styles.page}>
      <View style={styles.glow} />
      <View style={styles.card}>
        <View style={styles.mark}><Text style={styles.markText}>✦</Text></View>
        <Text style={styles.brand}>agri<Text style={styles.brandLight}>nest</Text></Text>
        {busy && !profile ? (
          <ActivityIndicator color="#237A4B" style={styles.loader} />
        ) : profile ? (
          <View style={styles.signedIn}>
            <Text style={styles.eyebrow}>YOUR FARM WORKSPACE</Text>
            <Text style={styles.heading}>Welcome, {profile.full_name.split(" ")[0]}</Text>
            <Text style={styles.description}>{profile.email}</Text>
            <View style={styles.roleTag}><Text style={styles.roleText}>{profile.role.replaceAll("_", " ")}</Text></View>
            <Pressable style={styles.button} onPress={() => void logout()} disabled={busy}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Sign out</Text>}
            </Pressable>
          </View>
        ) : (
          <View style={styles.form}>
            <Text style={styles.eyebrow}>WELCOME BACK</Text>
            <Text style={styles.heading}>Sign in to AgriNest</Text>
            <Text style={styles.description}>A clearer view of your farm, wherever you are.</Text>
            <Text style={styles.label}>Email address</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              placeholder="you@yourfarm.com"
              placeholderTextColor="#95A39A"
            />
            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="password"
              placeholder="Your password"
              placeholderTextColor="#95A39A"
            />
            {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
            <Pressable style={styles.button} onPress={() => void submit()} disabled={busy || !email || !password}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Sign in</Text>}
            </Pressable>
            <Text style={styles.footnote}>Secure sessions are stored on this device only.</Text>
          </View>
        )}
      </View>
      <StatusBar style="dark" />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F2F7F3",
    padding: 22,
  },
  glow: {
    position: "absolute",
    top: "12%",
    right: "-18%",
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: "#DCEEDF",
  },
  card: {
    width: "100%",
    maxWidth: 430,
    padding: 28,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.9)",
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.78)",
    shadowColor: "#174B32",
    shadowOpacity: 0.1,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 14 },
    elevation: 5,
  },
  mark: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: "#E5F0E4",
  },
  markText: { color: "#237A4B", fontSize: 22 },
  brand: { marginTop: 10, color: "#174B32", fontSize: 19, fontWeight: "800", letterSpacing: -0.8 },
  brandLight: { color: "#6E8373", fontWeight: "400" },
  form: { marginTop: 30 },
  signedIn: { alignItems: "flex-start", marginTop: 32 },
  eyebrow: { color: "#64816C", fontSize: 10, fontWeight: "700", letterSpacing: 1.4 },
  heading: { marginTop: 9, color: "#183B29", fontSize: 26, fontWeight: "700", letterSpacing: -0.8 },
  description: { marginTop: 8, marginBottom: 22, color: "#748078", fontSize: 13, lineHeight: 20 },
  label: { marginTop: 15, marginBottom: 7, color: "#435C4B", fontSize: 12, fontWeight: "600" },
  input: {
    minHeight: 47,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: "rgba(40,84,55,0.16)",
    borderRadius: 10,
    color: "#203B2C",
    backgroundColor: "rgba(255,255,255,0.78)",
    fontSize: 13,
  },
  error: { marginTop: 13, color: "#9C3E37", fontSize: 12, lineHeight: 18 },
  button: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 21,
    borderRadius: 10,
    backgroundColor: "#1D603C",
  },
  buttonText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  footnote: { marginTop: 17, color: "#89938B", fontSize: 10, textAlign: "center" },
  roleTag: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 8, backgroundColor: "#E8F1E7" },
  roleText: { color: "#376648", fontSize: 11, fontWeight: "600", textTransform: "capitalize" },
  loader: { margin: 28 },
});
