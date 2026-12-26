import assert from "node:assert/strict";
import test from "node:test";
import {
  ANDROID_RESULT_CANCELED,
  UPI_APPS,
  buildUpiUrl,
  checkUpiAppAvailability,
  evaluateOrderAfterUpiReturn,
  formatUpiDiagnosticSummary,
  isPlaceholderUpiId,
  launchUpiPaymentApp,
  maskUpiId,
  validateRealUpiId,
  validateUpiLaunchConfig,
} from "./upi.ts";

const sampleOrder = {
  id: "9a7d2c1e-4444-4bbb-8ccc-1234567890ab",
  listing_title: "Organic Red Tomatoes & Onions",
  total_price: "40.00",
  final_payable_amount: "40.00",
  razorpay_order_id: "order_RzTest40",
};

const sampleConfig = {
  online_upi_enabled: true,
  direct_upi_enabled: true,
  merchant_upi_id: "agrinest.farms@icici",
  merchant_name: "AgriNest Market",
  merchant_category_code: "5499",
  pay_at_pickup_enabled: true,
  advance_discount_percent: "0.00",
};

const sampleIntent = {
  key_id: "rzp_test_123",
  razorpay_order_id: "order_RzTest40",
  order_reference: "order_RzTest40",
  merchant_upi_id: "agrinest.farms@icici",
  seller_upi_id: "farmer.ravi@okicici",
  upi_source: "merchant",
  merchant_name: "AgriNest Market",
  merchant_category_code: "5499",
  amount_paise: 4000,
  currency: "INR",
  amount: "40.00",
  discount_percent: "0.00",
  discount_amount: "0.00",
  final_payable_amount: "40.00",
  order_id: sampleOrder.id,
  listing_title: sampleOrder.listing_title,
  buyer_name: "Ravi Kumar",
  buyer_email: "ravi@example.com",
  contact_phone: "+919876543210",
};

test("UPI_APPS defines PhonePe, Google Pay, Paytm, and Other UPI App with expected packages/schemes", () => {
  const byId = Object.fromEntries(UPI_APPS.map((app) => [app.id, app]));
  assert.equal(byId.phonepe.packageName, "com.phonepe.app");
  assert.deepEqual([...byId.phonepe.schemes], ["phonepe://pay"]);

  assert.equal(byId.gpay.packageName, "com.google.android.apps.nbu.paisa.user");
  assert.deepEqual([...byId.gpay.schemes], ["tez://upi/pay", "gpay://upi/pay"]);

  assert.equal(byId.paytm.packageName, "net.one97.paytm");
  assert.deepEqual([...byId.paytm.schemes], ["paytmmp://pay"]);

  assert.equal(byId.upi.packageName, null);
  assert.deepEqual([...byId.upi.schemes], ["upi://pay"]);
  assert.equal(byId.upi.isChooser, true);
});

test("validateRealUpiId rejects missing, malformed, and placeholder VPAs cleanly", () => {
  assert.equal(validateRealUpiId("").ok, false);
  assert.equal(validateRealUpiId("not-a-vpa").ok, false);
  assert.equal(isPlaceholderUpiId("merchant@upi"), true);
  assert.equal(isPlaceholderUpiId("test@okicici"), true);
  assert.equal(isPlaceholderUpiId("probe@upi"), true);

  const phCheck = validateRealUpiId("test@okicici");
  assert.equal(phCheck.ok, false);
  if (!phCheck.ok) {
    assert.equal(phCheck.kind, "placeholder_upi_id");
  }

  const realCheck = validateRealUpiId("  Farmer.Ravi@OKICICI  ");
  assert.equal(realCheck.ok, true);
  if (realCheck.ok) {
    assert.equal(realCheck.value, "farmer.ravi@okicici");
  }
});

test("validateUpiLaunchConfig and buildUpiUrl encode NPCI-compliant ₹40.00 PhonePe parameters", () => {
  const res = validateUpiLaunchConfig({
    paymentConfig: sampleConfig,
    intent: { ...sampleIntent, final_payable_amount: "40" },
    order: { ...sampleOrder, listing_title: "Fresh Tomatoes & Chili 🍅 #1" },
  });
  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(res.params.pa, "agrinest.farms@icici");
  assert.equal(res.params.pn, "AgriNest Market");
  assert.equal(res.params.am, "40.00");
  assert.equal(res.params.tr, "order_RzTest40");
  assert.equal(res.params.cu, "INR");
  assert.equal(res.params.mc, "5499");
  assert.ok(!res.params.tn.includes("&") && !res.params.tn.includes("🍅"));

  const url = buildUpiUrl("upi://pay", res.params);
  assert.ok(url.startsWith("upi://pay?pa=agrinest.farms%40icici"));
  assert.ok(!url.includes("+"), "NPCI UPI query parameters must use %20 instead of '+'");
  assert.ok(url.includes("am=40.00"));
  assert.ok(url.includes("cu=INR"));
  assert.ok(url.includes("mc=5499"));
  assert.ok(url.includes("tr=order_RzTest40"));
});

test("PhonePe launches via native Android package intent (upi://pay + com.phonepe.app) and masks diagnostics", async () => {
  const phonepe = UPI_APPS.find((a) => a.id === "phonepe");
  const nativeChecks = [];
  const nativeStarts = [];
  const diagnostics = [];

  const result = await launchUpiPaymentApp(
    phonepe,
    { paymentConfig: sampleConfig, intent: sampleIntent, order: sampleOrder },
    {
      platformOS: "android",
      canOpenURL: async () => false,
      openURL: async () => {
        throw new Error("openURL should not run when AgriNestUpi native module launches PhonePe");
      },
      nativeUpi: {
        isUpiAppInstalled: (upiUrl, packageName) => {
          nativeChecks.push({ upiUrl, packageName });
          return packageName === "com.phonepe.app";
        },
        startUpiIntent: async (upiUrl, packageName, chooserTitle) => {
          nativeStarts.push({ upiUrl, packageName, chooserTitle });
          return { resultCode: -1, status: "FAILURE", responseCode: "ZA" };
        },
      },
      onDiagnostic: (diag) => diagnostics.push(diag),
    },
  );

  assert.equal(nativeChecks.length, 1);
  assert.equal(nativeChecks[0].packageName, "com.phonepe.app");
  assert.equal(nativeStarts.length, 1);
  assert.equal(nativeStarts[0].packageName, "com.phonepe.app");
  assert.equal(nativeStarts[0].chooserTitle, null);
  assert.ok(nativeStarts[0].upiUrl.startsWith("upi://pay?pa=agrinest.farms%40icici"));

  assert.equal(result.outcome, "returned_from_app");
  if (result.outcome !== "returned_from_app") return;
  assert.equal(result.targetPackage, "com.phonepe.app");
  assert.equal(result.cancelled, true);
  assert.equal(result.upiCallbackFailed, true);
  assert.equal(result.upiCallbackStatus, "FAILURE");
  assert.equal(maskUpiId("agrinest.farms@icici"), "ag***@icici");
  assert.doesNotMatch(formatUpiDiagnosticSummary(result.diagnostic), /agrinest\.farms/);
  assert.ok(diagnostics.length >= 2);
});

test("Google Pay button checks tez:// and falls back to gpay:// when native module absent", async () => {
  const gpay = UPI_APPS.find((a) => a.id === "gpay");
  const probed = [];
  const launched = [];

  const result = await launchUpiPaymentApp(
    gpay,
    { paymentConfig: sampleConfig, intent: sampleIntent, order: sampleOrder },
    {
      platformOS: "android",
      canOpenURL: async (url) => {
        probed.push(url);
        return url === "gpay://upi/pay";
      },
      openURL: async () => true,
      startActivityAsync: async (action, params) => {
        launched.push({ action, params });
        return { resultCode: ANDROID_RESULT_CANCELED };
      },
    },
  );

  assert.equal(probed.length, 2);
  assert.equal(probed[0], "tez://upi/pay");
  assert.equal(probed[1], "gpay://upi/pay");
  assert.equal(launched.length, 1);
  assert.ok(launched[0].params.data.startsWith("gpay://upi/pay?pa=agrinest.farms%40icici"));
  assert.equal(result.outcome, "returned_from_app");
  if (result.outcome !== "returned_from_app") return;
  assert.equal(result.targetPackage, "com.google.android.apps.nbu.paisa.user");
  assert.equal(result.cancelled, true);
});

test("Paytm button launches Paytm directly via package intent when AgriNestUpi native module present", async () => {
  const paytm = UPI_APPS.find((a) => a.id === "paytm");
  const launched = [];

  const result = await launchUpiPaymentApp(
    paytm,
    { paymentConfig: sampleConfig, intent: sampleIntent, order: sampleOrder },
    {
      platformOS: "android",
      canOpenURL: async () => false,
      openURL: async () => true,
      nativeUpi: {
        isUpiAppInstalled: (_url, pkg) => pkg === "net.one97.paytm",
        startUpiIntent: async (upiUrl, packageName) => {
          launched.push({ upiUrl, packageName });
          return { resultCode: -1, status: "SUCCESS" };
        },
      },
    },
  );

  assert.equal(launched.length, 1);
  assert.equal(launched[0].packageName, "net.one97.paytm");
  assert.ok(launched[0].upiUrl.startsWith("upi://pay?"));
  assert.equal(result.outcome, "returned_from_app");
  if (result.outcome !== "returned_from_app") return;
  assert.equal(result.cancelled, false);
});

test("Other UPI App opens Android Intent chooser when nativeUpi present or generic upi://pay fallback", async () => {
  const otherUpi = UPI_APPS.find((a) => a.id === "upi");
  const nativeCalls = [];

  const nativeChooserResult = await launchUpiPaymentApp(
    otherUpi,
    { paymentConfig: sampleConfig, intent: sampleIntent, order: sampleOrder },
    {
      platformOS: "android",
      canOpenURL: async () => false,
      openURL: async () => true,
      nativeUpi: {
        isUpiAppInstalled: (_url, pkg) => pkg === null,
        startUpiIntent: async (upiUrl, packageName, chooserTitle) => {
          nativeCalls.push({ upiUrl, packageName, chooserTitle });
          return { resultCode: ANDROID_RESULT_CANCELED };
        },
      },
    },
  );

  assert.equal(nativeCalls.length, 1);
  assert.equal(nativeCalls[0].packageName, null);
  assert.equal(nativeCalls[0].chooserTitle, "Pay with UPI");
  assert.equal(nativeChooserResult.outcome, "returned_from_app");
  if (nativeChooserResult.outcome === "returned_from_app") {
    assert.equal(nativeChooserResult.cancelled, true);
  }
});

test("Unavailable selected app shows clear message and does not launch", async () => {
  const phonepe = UPI_APPS.find((a) => a.id === "phonepe");
  let openCalled = false;

  const avail = await checkUpiAppAvailability(phonepe, {
    platformOS: "android",
    canOpenURL: async () => false,
    nativeUpi: {
      isUpiAppInstalled: (_url, pkg) => pkg === null,
      startUpiIntent: async () => ({ resultCode: -1 }),
    },
  });
  assert.equal(avail.available, false);
  if (!avail.available) {
    assert.match(avail.reason, /PhonePe.*not installed/i);
    assert.equal(avail.hasOtherUpiApp, true);
  }

  const result = await launchUpiPaymentApp(
    phonepe,
    { paymentConfig: sampleConfig, intent: sampleIntent, order: sampleOrder },
    {
      platformOS: "android",
      canOpenURL: async () => false,
      openURL: async () => {
        openCalled = true;
        return true;
      },
    },
  );

  assert.equal(openCalled, false);
  assert.equal(result.outcome, "not_installed");
});

test("Missing Razorpay credentials, missing UPI ID, or placeholder UPI ID blocks launch cleanly", async () => {
  const phonepe = UPI_APPS.find((a) => a.id === "phonepe");
  let launched = false;

  const missingRz = await launchUpiPaymentApp(
    phonepe,
    {
      paymentConfig: { ...sampleConfig, online_upi_enabled: false, direct_upi_enabled: false },
      intent: sampleIntent,
      order: sampleOrder,
    },
    {
      platformOS: "android",
      canOpenURL: async () => true,
      openURL: async () => {
        launched = true;
        return true;
      },
    },
  );
  assert.equal(launched, false);
  assert.equal(missingRz.outcome, "blocked_config");

  const placeholderRes = await launchUpiPaymentApp(
    phonepe,
    {
      paymentConfig: { ...sampleConfig, merchant_upi_id: "merchant@upi" },
      intent: { ...sampleIntent, merchant_upi_id: "merchant@upi" },
      order: sampleOrder,
    },
    {
      platformOS: "android",
      canOpenURL: async () => true,
      openURL: async () => {
        launched = true;
        return true;
      },
    },
  );
  assert.equal(launched, false);
  assert.equal(placeholderRes.outcome, "blocked_config");
  if (placeholderRes.outcome === "blocked_config") {
    assert.equal(placeholderRes.kind, "placeholder_upi_id");
    assert.match(placeholderRes.message, /Placeholder/i);
  }
});

test("PhonePe callback SUCCESS or FAILURE never marks order Paid without backend verification", () => {
  const callbackSuccessUnverified = evaluateOrderAfterUpiReturn({
    refreshedOrder: { payment_status: "pending", payment_failure_reason: "" },
    appLabel: "PhonePe",
    cancelledInApp: false,
    upiCallbackStatus: "SUCCESS",
  });
  assert.equal(callbackSuccessUnverified.status, "pending");
  assert.equal(callbackSuccessUnverified.tone, "info");
  assert.equal(callbackSuccessUnverified.openVerification, true);
  assert.match(callbackSuccessUnverified.message, /NOT been marked Paid/i);

  const callbackFailure = evaluateOrderAfterUpiReturn({
    refreshedOrder: { payment_status: "pending", payment_failure_reason: "" },
    appLabel: "PhonePe",
    cancelledInApp: true,
    upiCallbackStatus: "FAILURE",
  });
  assert.equal(callbackFailure.status, "pending");
  assert.equal(callbackFailure.tone, "warning");
  assert.match(callbackFailure.message, /FAILURE/i);

  const backendVerified = evaluateOrderAfterUpiReturn({
    refreshedOrder: { payment_status: "paid", payment_failure_reason: "" },
    appLabel: "PhonePe",
    cancelledInApp: false,
    upiCallbackStatus: "SUCCESS",
  });
  assert.equal(backendVerified.status, "paid");
  assert.equal(backendVerified.tone, "success");
});

test("Web platform preserves web flow without calling native Android UPI intents", async () => {
  const phonepe = UPI_APPS.find((a) => a.id === "phonepe");
  let touched = false;
  const result = await launchUpiPaymentApp(
    phonepe,
    { paymentConfig: sampleConfig, intent: sampleIntent, order: sampleOrder },
    {
      platformOS: "web",
      canOpenURL: async () => {
        touched = true;
        return true;
      },
      openURL: async () => {
        touched = true;
        return true;
      },
    },
  );
  assert.equal(touched, false);
  assert.equal(result.outcome, "unsupported_platform");
});
