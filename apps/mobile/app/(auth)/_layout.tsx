import { Redirect, Stack } from "expo-router";
import { useAuth } from "../../src/auth-context";
import { useTheme } from "../../src/theme-context";

export default function AuthLayout() {
  const { profile, loading } = useAuth();
  const { colors } = useTheme();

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
