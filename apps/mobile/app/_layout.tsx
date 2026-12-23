import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "../src/auth-context";
import { colors } from "../src/theme";

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            staleTime: 30_000,
          },
        },
      }),
  );

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.bg },
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="farms/[id]" options={{ headerShown: true, title: "Farm Details", headerTintColor: colors.primary, headerStyle: { backgroundColor: colors.bg } }} />
            <Stack.Screen name="crops/[id]" options={{ headerShown: true, title: "Crop Details", headerTintColor: colors.primary, headerStyle: { backgroundColor: colors.bg } }} />
            <Stack.Screen name="market/[id]" options={{ headerShown: true, title: "Listing", headerTintColor: colors.primary, headerStyle: { backgroundColor: colors.bg } }} />
            <Stack.Screen name="orders/[id]" options={{ headerShown: true, title: "Order Details", headerTintColor: colors.primary, headerStyle: { backgroundColor: colors.bg } }} />
          </Stack>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
