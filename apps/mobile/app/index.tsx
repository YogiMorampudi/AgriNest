import { Redirect } from "expo-router";
import { View } from "react-native";
import { useAuth } from "../src/auth-context";
import { LoadingView } from "../src/components/ui";
import { colors } from "../src/theme";

export default function IndexGate() {
  const { profile, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <LoadingView label="Restoring your session..." />
      </View>
    );
  }

  return <Redirect href={profile ? "/(tabs)" : "/(auth)/login"} />;
}
