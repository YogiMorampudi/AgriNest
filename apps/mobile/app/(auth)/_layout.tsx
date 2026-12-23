import { Redirect, Stack } from "expo-router";
import { useAuth } from "../../src/auth-context";
import { colors } from "../../src/theme";

export default function AuthLayout() {
  const { profile, loading } = useAuth();

  if (!loading && profile) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    />
  );
}
