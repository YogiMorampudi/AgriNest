import type {
  MarketplacePaymentConfig,
  PaymentIntentResponse,
  ProduceOrder,
} from "./types";

export type UpiAppId = "phonepe" | "gpay" | "paytm" | "upi";

export interface UpiAppSpec {
  id: UpiAppId;
  label: string;
  packageName: string | null;
  schemes: readonly string[];
  isChooser?: boolean;
}

export const UPI_APPS: readonly UpiAppSpec[] = [
  {
    id: "phonepe",
    label: "PhonePe",
    packageName: "com.phonepe.app",
    schemes: ["phonepe://pay"],
  },
  {
    id: "gpay",
    label: "Google Pay",
    packageName: "com.google.android.apps.nbu.paisa.user",
    schemes: ["tez://upi/pay", "gpay://upi/pay"],
  },
  {
    id: "paytm",
    label: "Paytm",
    packageName: "net.one97.paytm",
    schemes: ["paytmmp://pay"],
  },
  {
    id: "upi",
    label: "Other UPI App",
    packageName: null,
    schemes: ["upi://pay"],
    isChooser: true,
  },
];

export interface UpiUrlParams {
  pa: string;
  pn: string;
  tr: string;
  tn: string;
  am: string;
  cu: string;
  mc?: string;
}

export type UpiConfigValidationResult =
  | { ok: true; params: UpiUrlParams; upiSource: string }
  | {
      ok: false;
      kind: "missing_razorpay" | "missing_upi_id" | "placeholder_upi_id" | "invalid_order_data";
      message: string;
    };

export type UpiAvailabilityResult =
  | { available: true; url: string; mode: "native_package" | "scheme"; app: UpiAppSpec }
  | { available: false; reason: string; hasOtherUpiApp: boolean; app: UpiAppSpec };

export interface NativeActivityResult {
  resultCode: number;
  data?: string;
}

export interface AgriNestUpiIntentResult {
  resultCode: number;
  status?: string;
  responseCode?: string;
  txnId?: string;
  txnRef?: string;
  approvalRefNo?: string;
  rawPresent?: boolean;
}

export interface AgriNestUpiNativeModule {
  isUpiAppInstalled(upiUrl: string, packageName: string | null): boolean;
  startUpiIntent(
    upiUrl: string,
    packageName: string | null,
    chooserTitle: string | null,
  ): Promise<AgriNestUpiIntentResult>;
}

export interface UpiDiagnosticInfo {
  appId: UpiAppId;
  packageName: string | null;
  transport: "android_package_intent" | "android_chooser" | "intent_launcher_scheme" | "linking_scheme" | "blocked";
  maskedPa: string;
  am: string;
  cu: string;
  tr: string;
  hasMc: boolean;
  resultCode?: number;
  upiCallbackStatus?: string;
  responseCode?: string;
}

export type UpiLaunchOutcome =
  | { outcome: "unsupported_platform"; message: string }
  | {
      outcome: "blocked_config";
      kind: "missing_razorpay" | "missing_upi_id" | "placeholder_upi_id" | "invalid_order_data";
      message: string;
      diagnostic?: UpiDiagnosticInfo;
    }
  | { outcome: "not_installed"; message: string; diagnostic?: UpiDiagnosticInfo }
  | {
      outcome: "returned_from_app";
      cancelled: boolean;
      upiCallbackFailed: boolean;
      upiCallbackStatus: string;
      responseCode: string;
      resultCode: number;
      launchUrl: string;
      targetPackage: string | null;
      appLabel: string;
      diagnostic: UpiDiagnosticInfo;
    }
  | {
      outcome: "launched_external";
      launchUrl: string;
      targetPackage: string | null;
      appLabel: string;
      diagnostic: UpiDiagnosticInfo;
    }
  | { outcome: "launch_error"; message: string; diagnostic?: UpiDiagnosticInfo };

export interface UpiReturnEvaluation {
  status: "paid" | "failed" | "pending";
  tone: "success" | "error" | "warning" | "info";
  cancelled: boolean;
  openVerification: boolean;
  message: string;
}

const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}[a-zA-Z0-9.-]{0,62}$/;
const MCC_REGEX = /^\d{4}$/;
const PLACEHOLDER_LOCAL_PARTS = new Set([
  "test",
  "example",
  "demo",
  "fake",
  "dummy",
  "sample",
  "probe",
  "placeholder",
  "merchant",
  "seller",
  "buyer",
  "user",
  "upi",
  "yourname",
  "yourupi",
  "abc",
  "123",
  "1234",
  "12345",
  "123456",
]);
const PLACEHOLDER_VPAS = new Set([
  "merchant@upi",
  "seller@upi",
  "test@upi",
  "example@upi",
  "demo@upi",
  "fake@upi",
  "probe@upi",
  "user@upi",
  "upi@upi",
  "name@okaxis",
  "username@okicici",
  "yourname@okaxis",
  "agrinest@upi",
]);
const FAILURE_CALLBACK_STATUSES = new Set([
  "FAILURE",
  "FAILED",
  "CANCEL",
  "CANCELLED",
  "CANCELED",
  "ABORTED",
  "DECLINED",
]);

export const ANDROID_RESULT_CANCELED = 0;

export function isPlaceholderUpiId(upiId: string): boolean {
  const normalized = (upiId || "").trim().toLowerCase();
  if (!normalized || !normalized.includes("@")) return false;
  if (PLACEHOLDER_VPAS.has(normalized)) return true;
  const [local, domain] = normalized.split("@", 2);
  if (PLACEHOLDER_LOCAL_PARTS.has(local)) return true;
  if (domain === "example" || domain === "test" || domain === "invalid" || domain === "placeholder") {
    return true;
  }
  return false;
}

export function validateRealUpiId(
  upiId: string | undefined | null,
): { ok: true; value: string } | { ok: false; kind: "missing_upi_id" | "placeholder_upi_id"; message: string } {
  const cleaned = (upiId ?? "").trim().toLowerCase();
  if (!cleaned) {
    return {
      ok: false,
      kind: "missing_upi_id",
      message:
        "Seller or Merchant UPI ID (pa) is missing. Configure a real active UPI ID in Seller Profile Settings or MERCHANT_UPI_ID on the server.",
    };
  }
  if (!UPI_VPA_REGEX.test(cleaned)) {
    return {
      ok: false,
      kind: "missing_upi_id",
      message: "Seller or Merchant UPI ID format is invalid (expected format like name@okicici or shop@ybl).",
    };
  }
  if (isPlaceholderUpiId(cleaned)) {
    return {
      ok: false,
      kind: "placeholder_upi_id",
      message:
        "Placeholder or test UPI IDs cannot be used for real UPI payments. Configure a real active UPI ID before paying.",
    };
  }
  return { ok: true, value: cleaned };
}

export function isValidMerchantUpiId(upiId: string): boolean {
  return validateRealUpiId(upiId).ok;
}

export function maskUpiId(upiId: string | undefined | null): string {
  const trimmed = (upiId ?? "").trim().toLowerCase();
  if (!trimmed || !trimmed.includes("@")) return "(missing)";
  const [local, psp] = trimmed.split("@", 2);
  const head = local.slice(0, Math.min(2, local.length));
  return `${head}***@${psp}`;
}

export function formatUpiAmount(rawAmount: string | number | null | undefined): string | null {
  if (rawAmount === null || rawAmount === undefined) return null;
  const trimmed = String(rawAmount).trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed.toFixed(2);
}

export function sanitizeUpiText(raw: string | undefined | null, fallback: string, maxLen: number): string {
  // Restrict to safe ASCII so PhonePe / PSP URI parsers do not fail on symbols or emoji.
  const cleaned = (raw ?? "")
    .replace(/[^A-Za-z0-9 .,()-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const base = cleaned || fallback;
  return base.slice(0, maxLen).trim();
}

export function sanitizeUpiReference(raw: string | undefined | null): string {
  return (raw ?? "")
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, 35);
}

export function buildUpiQueryString(params: UpiUrlParams): string {
  const entries: [string, string][] = [
    ["pa", params.pa],
    ["pn", params.pn],
    ["am", params.am],
    ["cu", params.cu],
    ["tr", params.tr],
    ["tn", params.tn],
  ];
  if (params.mc && MCC_REGEX.test(params.mc)) {
    entries.splice(2, 0, ["mc", params.mc]);
  }
  // NPCI UPI Intent spec requires %20 encoding for spaces rather than '+'.
  return entries.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
}

export function buildUpiUrl(schemeBase: string, params: UpiUrlParams): string {
  return `${schemeBase}?${buildUpiQueryString(params)}`;
}

export function formatUpiDiagnosticSummary(diag: UpiDiagnosticInfo): string {
  const parts = [
    `app=${diag.appId}`,
    `pkg=${diag.packageName ?? "chooser"}`,
    `via=${diag.transport}`,
    `pa=${diag.maskedPa}`,
    `am=${diag.am || "-"}`,
    `cu=${diag.cu || "-"}`,
    `tr=${diag.tr || "-"}`,
  ];
  if (diag.resultCode !== undefined) parts.push(`rc=${diag.resultCode}`);
  if (diag.upiCallbackStatus) parts.push(`cb=${diag.upiCallbackStatus}`);
  if (diag.responseCode) parts.push(`resp=${diag.responseCode}`);
  return parts.join(" | ");
}

export function logUpiDiagnostic(event: string, diag: UpiDiagnosticInfo) {
  console.info(`[AgriNestUPI] ${event}: ${formatUpiDiagnosticSummary(diag)}`);
}

export function validateUpiLaunchConfig(input: {
  paymentConfig?: MarketplacePaymentConfig | null;
  intent?: Partial<PaymentIntentResponse> | null;
  order: Pick<
    ProduceOrder,
    "id" | "listing_title" | "final_payable_amount" | "total_price" | "razorpay_order_id"
  >;
}): UpiConfigValidationResult {
  const { paymentConfig, intent, order } = input;
  if (paymentConfig?.online_upi_enabled === false) {
    return {
      ok: false,
      kind: "missing_razorpay",
      message:
        "Razorpay credentials are not configured on the backend server yet (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET missing). Choose Pay at Pickup or configure Razorpay credentials on the server.",
    };
  }

  const rawPayeeUpi = intent?.merchant_upi_id ?? intent?.seller_upi_id ?? paymentConfig?.merchant_upi_id ?? "";
  const vpaCheck = validateRealUpiId(rawPayeeUpi);
  if (!vpaCheck.ok) {
    const serverIssue = (intent?.upi_config_issue || paymentConfig?.upi_config_issue || "").trim();
    return {
      ok: false,
      kind: vpaCheck.kind,
      message: serverIssue || vpaCheck.message,
    };
  }

  const rawRef =
    intent?.order_reference ??
    intent?.razorpay_order_id ??
    order.razorpay_order_id ??
    "";
  const orderReference = sanitizeUpiReference(rawRef);
  if (!orderReference) {
    return {
      ok: false,
      kind: "invalid_order_data",
      message:
        "Order transaction reference (tr) is missing. Initialize the Razorpay payment session first before launching a UPI app.",
    };
  }

  const amount = formatUpiAmount(
    intent?.final_payable_amount ?? order.final_payable_amount ?? order.total_price,
  );
  if (!amount) {
    return {
      ok: false,
      kind: "invalid_order_data",
      message: "Order payable amount is missing or invalid.",
    };
  }

  const merchantName = sanitizeUpiText(
    intent?.merchant_name ?? paymentConfig?.merchant_name,
    "AgriNest",
    40,
  );
  const currency = sanitizeUpiText(intent?.currency ?? "INR", "INR", 6).toUpperCase();
  if (currency !== "INR") {
    return {
      ok: false,
      kind: "invalid_order_data",
      message: "UPI payments support INR currency only.",
    };
  }
  const shortRef = orderReference.slice(-8);
  const note = sanitizeUpiText(
    `Order ${order.listing_title} ${shortRef}`,
    `Order ${shortRef}`,
    50,
  );
  const rawMcc = (intent?.merchant_category_code ?? paymentConfig?.merchant_category_code ?? "").trim();

  return {
    ok: true,
    upiSource: intent?.upi_source ?? "merchant",
    params: {
      pa: vpaCheck.value,
      pn: merchantName,
      tr: orderReference,
      tn: note,
      am: amount,
      cu: "INR",
      ...(MCC_REGEX.test(rawMcc) ? { mc: rawMcc } : {}),
    },
  };
}

export async function checkUpiAppAvailability(
  app: UpiAppSpec,
  deps: {
    platformOS: string;
    canOpenURL: (url: string) => Promise<boolean>;
    nativeUpi?: AgriNestUpiNativeModule | null;
    standardUpiUrl?: string;
  },
): Promise<UpiAvailabilityResult> {
  const genericProbeUrl = deps.standardUpiUrl || "upi://pay";

  // When running with AgriNestUpi native module on Android, probe Android package visibility
  // directly using standard NPCI upi://pay + setPackage(packageName).
  if (deps.platformOS === "android" && deps.nativeUpi) {
    try {
      const installed = deps.nativeUpi.isUpiAppInstalled(genericProbeUrl, app.packageName);
      if (installed) {
        return {
          available: true,
          url: genericProbeUrl,
          mode: "native_package",
          app,
        };
      }
      const hasAnyUpi = deps.nativeUpi.isUpiAppInstalled(genericProbeUrl, null);
      if (app.id !== "upi") {
        return {
          available: false,
          app,
          hasOtherUpiApp: hasAnyUpi,
          reason: hasAnyUpi
            ? `${app.label} (${app.packageName}) is not installed on this device. Install ${app.label} or tap Other UPI App to choose an installed UPI app.`
            : `${app.label} is not installed, and no UPI app was detected on this device.`,
        };
      }
      return {
        available: false,
        app,
        hasOtherUpiApp: false,
        reason:
          "No UPI app is installed on this device. Install PhonePe, Google Pay, Paytm, or another UPI app to continue.",
      };
    } catch {
      // Fall through to Linking.canOpenURL probe if native probe fails unexpectedly.
    }
  }

  for (const scheme of app.schemes) {
    const url = deps.standardUpiUrl && scheme === "upi://pay" ? deps.standardUpiUrl : scheme;
    try {
      if (await deps.canOpenURL(url)) {
        return { available: true, url, mode: "scheme", app };
      }
    } catch {
      // Check next scheme candidate.
    }
  }

  if (app.id !== "upi") {
    let hasOtherUpiApp = false;
    try {
      hasOtherUpiApp = await deps.canOpenURL("upi://pay");
    } catch {
      hasOtherUpiApp = false;
    }
    return {
      available: false,
      app,
      hasOtherUpiApp,
      reason: hasOtherUpiApp
        ? `${app.label} (${app.packageName}) is not installed on this device. Install ${app.label} or tap Other UPI App to choose an installed UPI app.`
        : `${app.label} is not installed, and no UPI app was detected on this device.`,
    };
  }

  return {
    available: false,
    app,
    hasOtherUpiApp: false,
    reason: "No UPI app is installed on this device. Install PhonePe, Google Pay, Paytm, or another UPI app to continue.",
  };
}

export interface LaunchUpiDependencies {
  platformOS: string;
  canOpenURL: (url: string) => Promise<boolean>;
  openURL: (url: string) => Promise<unknown>;
  nativeUpi?: AgriNestUpiNativeModule | null;
  startActivityAsync?: ((
    action: string,
    params: { data: string },
  ) => Promise<NativeActivityResult>) | null;
  onDiagnostic?: (diag: UpiDiagnosticInfo) => void;
}

export async function launchUpiPaymentApp(
  app: UpiAppSpec,
  input: {
    paymentConfig?: MarketplacePaymentConfig | null;
    intent?: Partial<PaymentIntentResponse> | null;
    order: Pick<
      ProduceOrder,
      "id" | "listing_title" | "final_payable_amount" | "total_price" | "razorpay_order_id"
    >;
  },
  deps: LaunchUpiDependencies,
): Promise<UpiLaunchOutcome> {
  if (deps.platformOS === "web") {
    return {
      outcome: "unsupported_platform",
      message:
        "Direct UPI app launching is available in the AgriNest Android app. On web, use Razorpay Checkout in Marketplace or verify your Razorpay Payment ID below.",
    };
  }

  const validation = validateUpiLaunchConfig(input);
  if (!validation.ok) {
    const blockedDiag: UpiDiagnosticInfo = {
      appId: app.id,
      packageName: app.packageName,
      transport: "blocked",
      maskedPa: maskUpiId(input.intent?.merchant_upi_id ?? input.paymentConfig?.merchant_upi_id),
      am: formatUpiAmount(input.intent?.final_payable_amount ?? input.order.final_payable_amount ?? input.order.total_price) ?? "",
      cu: "INR",
      tr: sanitizeUpiReference(input.intent?.order_reference ?? input.intent?.razorpay_order_id ?? input.order.razorpay_order_id),
      hasMc: false,
    };
    logUpiDiagnostic("blocked", blockedDiag);
    deps.onDiagnostic?.(blockedDiag);
    return {
      outcome: "blocked_config",
      kind: validation.kind,
      message: validation.message,
      diagnostic: blockedDiag,
    };
  }

  const standardUpiUrl = buildUpiUrl("upi://pay", validation.params);
  const availability = await checkUpiAppAvailability(app, {
    platformOS: deps.platformOS,
    canOpenURL: deps.canOpenURL,
    nativeUpi: deps.nativeUpi,
    standardUpiUrl,
  });

  if (!availability.available) {
    const notInstalledDiag: UpiDiagnosticInfo = {
      appId: app.id,
      packageName: app.packageName,
      transport: "blocked",
      maskedPa: maskUpiId(validation.params.pa),
      am: validation.params.am,
      cu: validation.params.cu,
      tr: validation.params.tr,
      hasMc: Boolean(validation.params.mc),
    };
    logUpiDiagnostic("not_installed", notInstalledDiag);
    deps.onDiagnostic?.(notInstalledDiag);
    return {
      outcome: "not_installed",
      message: availability.reason,
      diagnostic: notInstalledDiag,
    };
  }

  const baseDiag: UpiDiagnosticInfo = {
    appId: app.id,
    packageName: app.packageName,
    transport:
      deps.platformOS === "android" && deps.nativeUpi
        ? app.isChooser
          ? "android_chooser"
          : "android_package_intent"
        : deps.startActivityAsync && !app.isChooser
          ? "intent_launcher_scheme"
          : "linking_scheme",
    maskedPa: maskUpiId(validation.params.pa),
    am: validation.params.am,
    cu: validation.params.cu,
    tr: validation.params.tr,
    hasMc: Boolean(validation.params.mc),
  };

  // Preferred Android path: standard NPCI upi://pay Intent targeted directly via setPackage(...)
  // or Intent.createChooser(...) using startActivityForResult (no FLAG_ACTIVITY_NEW_TASK).
  if (deps.platformOS === "android" && deps.nativeUpi) {
    try {
      logUpiDiagnostic("launching_native", baseDiag);
      deps.onDiagnostic?.(baseDiag);
      const result = await deps.nativeUpi.startUpiIntent(
        standardUpiUrl,
        app.packageName,
        app.isChooser ? "Pay with UPI" : null,
      );
      const cbStatus = (result.status ?? "").trim().toUpperCase();
      const cbFailed = FAILURE_CALLBACK_STATUSES.has(cbStatus);
      const cancelled = result.resultCode === ANDROID_RESULT_CANCELED || cbFailed;
      const returnDiag: UpiDiagnosticInfo = {
        ...baseDiag,
        resultCode: result.resultCode,
        upiCallbackStatus: cbStatus || undefined,
        responseCode: (result.responseCode ?? "").trim() || undefined,
      };
      logUpiDiagnostic("returned_native", returnDiag);
      deps.onDiagnostic?.(returnDiag);
      return {
        outcome: "returned_from_app",
        cancelled,
        upiCallbackFailed: cbFailed,
        upiCallbackStatus: cbStatus,
        responseCode: (result.responseCode ?? "").trim(),
        resultCode: result.resultCode,
        launchUrl: standardUpiUrl,
        targetPackage: app.packageName,
        appLabel: app.label,
        diagnostic: returnDiag,
      };
    } catch (err) {
      logUpiDiagnostic("native_launch_error", baseDiag);
      return {
        outcome: "launch_error",
        message: `Unable to open ${app.label}. ${err instanceof Error ? err.message : "Try Other UPI App."}`,
        diagnostic: baseDiag,
      };
    }
  }

  // Fallback path for environments without the AgriNestUpi native module (e.g. older dev build).
  const schemeUrl =
    app.isChooser || availability.url.startsWith("upi://pay?")
      ? standardUpiUrl
      : buildUpiUrl(availability.url, validation.params);

  if (deps.platformOS === "android" && deps.startActivityAsync && !app.isChooser) {
    try {
      logUpiDiagnostic("launching_intent_fallback", baseDiag);
      deps.onDiagnostic?.(baseDiag);
      const result = await deps.startActivityAsync("android.intent.action.VIEW", {
        data: schemeUrl,
      });
      const cancelled = result.resultCode === ANDROID_RESULT_CANCELED;
      const returnDiag: UpiDiagnosticInfo = { ...baseDiag, resultCode: result.resultCode };
      logUpiDiagnostic("returned_intent_fallback", returnDiag);
      deps.onDiagnostic?.(returnDiag);
      return {
        outcome: "returned_from_app",
        cancelled,
        upiCallbackFailed: false,
        upiCallbackStatus: "",
        responseCode: "",
        resultCode: result.resultCode,
        launchUrl: schemeUrl,
        targetPackage: app.packageName,
        appLabel: app.label,
        diagnostic: returnDiag,
      };
    } catch (err) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: unknown }).code)
          : "";
      const isUnavailable =
        code === "ERR_UNAVAILABLE" ||
        (err instanceof Error &&
          (err.name === "UnavailabilityError" ||
            err.message.toLowerCase().includes("cannot find native module")));
      if (!isUnavailable) {
        return {
          outcome: "launch_error",
          message: `Unable to open ${app.label}. ${err instanceof Error ? err.message : "Try Other UPI App."}`,
          diagnostic: baseDiag,
        };
      }
    }
  }

  try {
    const linkDiag: UpiDiagnosticInfo = { ...baseDiag, transport: "linking_scheme" };
    logUpiDiagnostic("launching_linking_fallback", linkDiag);
    deps.onDiagnostic?.(linkDiag);
    await deps.openURL(schemeUrl);
    return {
      outcome: "launched_external",
      launchUrl: schemeUrl,
      targetPackage: app.packageName,
      appLabel: app.label,
      diagnostic: linkDiag,
    };
  } catch (err) {
    return {
      outcome: "launch_error",
      message: `Unable to launch ${app.label}. ${err instanceof Error ? err.message : "Try again or choose another UPI app."}`,
      diagnostic: baseDiag,
    };
  }
}

export function evaluateOrderAfterUpiReturn(input: {
  refreshedOrder?: Pick<ProduceOrder, "payment_status" | "payment_failure_reason"> | null;
  appLabel: string;
  cancelledInApp: boolean;
  upiCallbackStatus?: string;
}): UpiReturnEvaluation {
  const { refreshedOrder, appLabel, cancelledInApp, upiCallbackStatus } = input;
  if (refreshedOrder?.payment_status === "paid") {
    return {
      status: "paid",
      tone: "success",
      cancelled: false,
      openVerification: false,
      message: `Payment via ${appLabel} was verified securely on the server and marked Paid.`,
    };
  }

  if (refreshedOrder?.payment_status === "failed") {
    return {
      status: "failed",
      tone: "error",
      cancelled: true,
      openVerification: false,
      message:
        refreshedOrder.payment_failure_reason ||
        `${appLabel} payment failed or was cancelled. Your order remains unpaid; you can retry anytime.`,
    };
  }

  if (upiCallbackStatus && FAILURE_CALLBACK_STATUSES.has(upiCallbackStatus.toUpperCase())) {
    return {
      status: "pending",
      tone: "warning",
      cancelled: true,
      openVerification: false,
      message: `${appLabel} reported status ${upiCallbackStatus}. Your order has NOT been marked Paid — choose a UPI app to retry or tap Mark Cancelled.`,
    };
  }

  if (cancelledInApp) {
    return {
      status: "pending",
      tone: "warning",
      cancelled: true,
      openVerification: false,
      message: `Payment in ${appLabel} was cancelled or not completed. Your order has NOT been marked Paid — choose a UPI app to retry or tap Mark Cancelled.`,
    };
  }

  return {
    status: "pending",
    tone: "info",
    cancelled: false,
    openVerification: true,
    message: `Returned from ${appLabel}. Payment has NOT been marked Paid yet — check server status once UPI settles or submit your Razorpay Payment ID & Signature below for verification.`,
  };
}
