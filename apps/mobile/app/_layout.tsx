import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "../src/auth-context";
import { CartProvider } from "../src/cart-context";
import { ThemeProvider, useTheme } from "../src/theme-context";

function RootNavigator() {
  const { colors, isDark } = useTheme();
  const headerOpts = {
    headerShown: true,
    headerTintColor: colors.primary,
    headerStyle: { backgroundColor: colors.card },
    headerTitleStyle: { color: colors.text, fontWeight: "700" as const },
  };

  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="cart" options={{ ...headerOpts, title: "Cart & Checkout" }} />
        <Stack.Screen name="reports" options={{ ...headerOpts, title: "Reports & Analytics" }} />
        <Stack.Screen name="farms/[id]" options={{ ...headerOpts, title: "Farm Details" }} />
        <Stack.Screen name="crops/[id]" options={{ ...headerOpts, title: "Crop Details" }} />
        <Stack.Screen name="market/[id]" options={{ ...headerOpts, title: "Listing" }} />
        <Stack.Screen name="orders/[id]" options={{ ...headerOpts, title: "Order Details" }} />
      </Stack>
    </>
  );
}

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
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <CartProvider>
              <RootNavigator />
            </CartProvider>
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
