import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { router, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "../src/auth-context";
import { CartProvider } from "../src/cart-context";
import { registerMobilePushNotifications } from "../src/notifications";
import { ThemeProvider, useTheme } from "../src/theme-context";

function NotificationBridge() {
  const { profile } = useAuth();

  useEffect(() => {
    if (!profile) return;
    void registerMobilePushNotifications();
  }, [profile]);

  useEffect(() => {
    const handleResponse = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const data = response.notification.request.content.data as Record<string, unknown> | undefined;
      const orderId = typeof data?.order_id === "string" ? data.order_id.trim() : "";
      if (orderId) {
        router.push(`/orders/${orderId}`);
      } else {
        router.push("/notifications");
      }
    };

    void Notifications.getLastNotificationResponseAsync().then(handleResponse);
    const sub = Notifications.addNotificationResponseReceivedListener(handleResponse);
    return () => {
      sub.remove();
    };
  }, []);

  return null;
}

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
      <NotificationBridge />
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
        <Stack.Screen name="notifications" options={{ ...headerOpts, title: "Notifications" }} />
        <Stack.Screen name="enquiries" options={{ ...headerOpts, title: "Marketplace Enquiries" }} />
        <Stack.Screen name="admin" options={{ ...headerOpts, title: "Admin & Moderation" }} />
        <Stack.Screen name="farms/[id]" options={{ ...headerOpts, title: "Farm Details" }} />
        <Stack.Screen name="crops/[id]" options={{ ...headerOpts, title: "Crop Details" }} />
        <Stack.Screen name="inventory/[id]" options={{ ...headerOpts, title: "Stock & Ledger" }} />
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
