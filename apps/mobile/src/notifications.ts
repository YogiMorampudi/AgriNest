import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { registerDevicePushToken, unregisterDevicePushToken } from "./api";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

let currentRegisteredToken: string | null = null;

export async function setupAndroidNotificationChannel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("orders", {
    name: "AgriNest Orders & Updates",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#1D603C",
  });
}

export async function registerMobilePushNotifications(): Promise<{
  status: "granted" | "denied" | "unavailable";
  token?: string;
  reason?: string;
}> {
  await setupAndroidNotificationChannel();

  if (!Device.isDevice) {
    return {
      status: "unavailable",
      reason: "Remote push notifications require a physical Android device.",
    };
  }

  const existing = await Notifications.getPermissionsAsync();
  let finalStatus = existing.status;
  if (finalStatus !== "granted") {
    const requested = await Notifications.requestPermissionsAsync();
    finalStatus = requested.status;
  }
  if (finalStatus !== "granted") {
    return { status: "denied" };
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;
  if (!projectId) {
    return {
      status: "unavailable",
      reason: "Missing EAS projectId configuration for push tokens.",
    };
  }

  try {
    const tokenRes = await Notifications.getExpoPushTokenAsync({ projectId });
    const token = tokenRes.data;
    await registerDevicePushToken({
      token,
      platform: Platform.OS === "ios" ? "ios" : "android",
      device_name: Device.modelName ?? Device.deviceName ?? "",
    });
    currentRegisteredToken = token;
    return { status: "granted", token };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    return {
      status: "unavailable",
      reason:
        msg.toLowerCase().includes("firebase") || msg.toLowerCase().includes("fcm")
          ? "Android FCM (google-services.json) must be configured in EAS for push delivery."
          : "Push token could not be issued in this runtime (requires an EAS build with FCM configured).",
    };
  }
}

export async function unregisterCurrentPushToken() {
  if (!currentRegisteredToken) return;
  const token = currentRegisteredToken;
  currentRegisteredToken = null;
  await unregisterDevicePushToken(token).catch(() => undefined);
}
