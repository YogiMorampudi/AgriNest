import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as IntentLauncher from "expo-intent-launcher";
import * as Linking from "expo-linking";
import { requireOptionalNativeModule } from "expo-modules-core";
import { useLocalSearchParams } from "expo-router";
import { CheckCircle2, KeyRound, MapPin, RotateCcw, ShieldCheck, Smartphone } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Alert, AppState, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  confirmPickupPayment,
  createOrderPayment,
  getMarketplacePaymentConfig,
  getOrder,
  refundOrder,
  regeneratePickupOtp,
  reportOrderPaymentFailed,
  updateOrderStatus,
  verifyOrderPayment,
  verifyPickupOtp,
} from "../../src/api";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingView,
  SuccessBanner,
  TextField,
} from "../../src/components/ui";
import { formatDate, formatDateTime, formatINR, humanize, orderStatusTone } from "../../src/format";
import { radius, spacing } from "../../src/theme";
import { useTheme } from "../../src/theme-context";
import type { PaymentIntentResponse } from "../../src/types";
import {
  UPI_APPS,
  type AgriNestUpiNativeModule,
  type UpiAppSpec,
  checkUpiAppAvailability,
  evaluateOrderAfterUpiReturn,
  formatUpiDiagnosticSummary,
  launchUpiPaymentApp,
} from "../../src/upi";

const nativeUpiModule =
  Platform.OS === "android"
    ? requireOptionalNativeModule<AgriNestUpiNativeModule>("AgriNestUpi")
    : null;

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const [rejectReason, setRejectReason] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [rzPaymentId, setRzPaymentId] = useState("");
  const [rzSignature, setRzSignature] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pendingNotice, setPendingNotice] = useState("");
  const [upiDiagnosticText, setUpiDiagnosticText] = useState("");
  const [rzOrderId, setRzOrderId] = useState("");
  const [paymentIntent, setPaymentIntent] = useState<PaymentIntentResponse | null>(null);
  const [launchingAppId, setLaunchingAppId] = useState<string | null>(null);
  const pendingExternalLaunchRef = useRef<{ appLabel: string } | null>(null);
  const appStateRef = useRef(AppState.currentState);

  const orderQuery = useQuery({
    queryKey: ["order", id],
    queryFn: () => getOrder(id!),
    enabled: Boolean(id),
  });

  const paymentConfigQuery = useQuery({
    queryKey: ["marketplace-payment-config"],
    queryFn: getMarketplacePaymentConfig,
  });

  const statusMutation = useMutation({
    mutationFn: (payload: { status: string; rejection_reason?: string; note?: string }) =>
      updateOrderStatus(id!, payload),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: ["order", id] });
      void qc.invalidateQueries({ queryKey: ["orders"] });
      void qc.invalidateQueries({ queryKey: ["listings"] });
      void qc.invalidateQueries({ queryKey: ["listing", updated.listing] });
      void qc.invalidateQueries({ queryKey: ["farm-summary"] });
      void qc.invalidateQueries({ queryKey: ["notifications-feed"] });
      setSuccess("Order status updated.");
      setRejectReason("");
      setStatusNote("");
      setError("");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not update order."),
  });

  const pickupPayMutation = useMutation({
    mutationFn: () => confirmPickupPayment(id!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["order", id] });
      void qc.invalidateQueries({ queryKey: ["orders"] });
      void qc.invalidateQueries({ queryKey: ["notifications-feed"] });
      setSuccess("Pickup payment confirmed as Paid.");
      setError("");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not confirm payment."),
  });

  const verifyOtpMutation = useMutation({
    mutationFn: (otp: string) => verifyPickupOtp(id!, otp),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["order", id] });
      void qc.invalidateQueries({ queryKey: ["orders"] });
      void qc.invalidateQueries({ queryKey: ["notifications-feed"] });
      setOtpInput("");
      setSuccess("Pickup OTP verified! Order marked as Completed / Collected.");
      setError("");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not verify pickup OTP."),
  });

  const regenOtpMutation = useMutation({
    mutationFn: () => regeneratePickupOtp(id!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["order", id] });
      void qc.invalidateQueries({ queryKey: ["notifications-feed"] });
      setSuccess("Fresh 6-digit pickup OTP issued to buyer.");
      setError("");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not regenerate OTP."),
  });

  const refundMutation = useMutation({
    mutationFn: (payload: { amount?: string; reason?: string }) => refundOrder(id!, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["order", id] });
      void qc.invalidateQueries({ queryKey: ["orders"] });
      void qc.invalidateQueries({ queryKey: ["notifications-feed"] });
      setRefundAmount("");
      setRefundReason("");
      setSuccess("Refund initiated via Razorpay.");
      setError("");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Could not issue refund."),
  });

  const paymentMutation = useMutation({
    mutationFn: () => createOrderPayment(id!),
    onSuccess: (intent) => {
      setPaymentIntent(intent);
      setRzOrderId(intent.razorpay_order_id);
      setPendingNotice(
        `Razorpay session initialized (${formatINR(intent.final_payable_amount)} • Ref ${intent.razorpay_order_id}). Complete payment in your UPI app; payment stays Pending until verified by the server.`,
      );
      setSuccess("");
      setError("");
    },
    onError: (err) => {
      setSuccess("");
      setPendingNotice("");
      setError(err instanceof Error ? err.message : "Could not start UPI payment.");
    },
  });

  const verifyPayMutation = useMutation({
    mutationFn: (activeOrderId: string) =>
      verifyOrderPayment(id!, {
        razorpay_order_id: activeOrderId,
        razorpay_payment_id: rzPaymentId.trim(),
        razorpay_signature: rzSignature.trim(),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["order", id] });
      void qc.invalidateQueries({ queryKey: ["orders"] });
      setVerifyOpen(false);
      setRzPaymentId("");
      setRzSignature("");
      setPendingNotice("");
      setSuccess("Payment verified securely on server and marked as Paid!");
      setError("");
    },
    onError: (err) => {
      setSuccess("");
      setError(err instanceof Error ? err.message : "Payment verification failed.");
    },
  });

  const failPayMutation = useMutation({
    mutationFn: (reason: string) => reportOrderPaymentFailed(id!, reason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["order", id] });
      void qc.invalidateQueries({ queryKey: ["orders"] });
      pendingExternalLaunchRef.current = null;
      setPendingNotice("");
      setError("Payment marked as failed or cancelled. Your order remains unpaid; you can retry anytime.");
      setSuccess("");
    },
    onError: (err) => {
      setSuccess("");
      setError(err instanceof Error ? err.message : "Could not update payment status.");
    },
  });

  async function reconcileReturnedPayment(
    appLabel: string,
    cancelledInApp: boolean,
    upiCallbackStatus?: string,
  ) {
    const refreshed = await orderQuery.refetch();
    void qc.invalidateQueries({ queryKey: ["orders"] });
    const latestOrder = refreshed.data ?? orderQuery.data;
    const evaluation = evaluateOrderAfterUpiReturn({
      refreshedOrder: latestOrder,
      appLabel,
      cancelledInApp,
      upiCallbackStatus,
    });
    if (evaluation.tone === "success") {
      setSuccess(evaluation.message);
      setPendingNotice("");
      setError("");
      setVerifyOpen(false);
    } else if (evaluation.tone === "error") {
      setError(evaluation.message);
      setPendingNotice("");
      setSuccess("");
    } else {
      setPendingNotice(evaluation.message);
      setSuccess("");
      setError("");
      if (evaluation.openVerification) {
        setVerifyOpen(true);
      }
    }
  }

  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      const previous = appStateRef.current;
      appStateRef.current = nextState;
      const pending = pendingExternalLaunchRef.current;
      if (pending && previous !== "active" && nextState === "active") {
        pendingExternalLaunchRef.current = null;
        void reconcileReturnedPayment(pending.appLabel, false);
      }
    });
    return () => sub.remove();
  }, [id]);

  async function handlePressUpiApp(app: UpiAppSpec) {
    if (launchingAppId || !orderQuery.data) return;
    const currentOrder = orderQuery.data;
    setLaunchingAppId(app.id);
    setError("");
    setSuccess("");
    setPendingNotice("");
    setUpiDiagnosticText("");

    try {
      let activeConfig = paymentConfigQuery.data;
      if (!activeConfig || paymentConfigQuery.isError) {
        const cfgResult = await paymentConfigQuery.refetch();
        activeConfig = cfgResult.data;
      }

      if (!activeConfig) {
        setError("Unable to load payment configuration from the backend server. Check your connection and retry.");
        return;
      }

      if (!activeConfig.online_upi_enabled) {
        setError(
          "Razorpay credentials are not configured on the backend server yet (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET missing). Ask the seller to accept Pay at Pickup or configure Razorpay keys on Render.",
        );
        return;
      }

      if (Platform.OS === "web") {
        setPendingNotice(
          "Direct Android UPI app launching is available in the AgriNest Android app. On web, use Razorpay Checkout in Marketplace or verify a payment ID below.",
        );
        return;
      }

      // Check UPI app availability before initializing a backend payment session.
      const preCheck = await checkUpiAppAvailability(app, {
        platformOS: Platform.OS,
        canOpenURL: Linking.canOpenURL,
        nativeUpi: nativeUpiModule,
      });
      if (!preCheck.available) {
        setError(preCheck.reason);
        return;
      }

      let activeIntent = paymentIntent;
      const currentRef = rzOrderId || currentOrder.razorpay_order_id;
      if (
        !activeIntent ||
        !currentRef ||
        activeIntent.razorpay_order_id !== currentRef
      ) {
        activeIntent = await paymentMutation.mutateAsync();
      }

      const launchResult = await launchUpiPaymentApp(
        app,
        {
          paymentConfig: activeConfig,
          intent: activeIntent,
          order: currentOrder,
        },
        {
          platformOS: Platform.OS,
          canOpenURL: Linking.canOpenURL,
          openURL: Linking.openURL,
          nativeUpi: nativeUpiModule,
          startActivityAsync: Platform.OS === "android" ? IntentLauncher.startActivityAsync : null,
          onDiagnostic: (diag) => setUpiDiagnosticText(formatUpiDiagnosticSummary(diag)),
        },
      );

      if (
        launchResult.outcome === "blocked_config" ||
        launchResult.outcome === "not_installed" ||
        launchResult.outcome === "launch_error"
      ) {
        setSuccess("");
        setPendingNotice("");
        setError(launchResult.message);
        return;
      }

      if (launchResult.outcome === "unsupported_platform") {
        setPendingNotice(launchResult.message);
        return;
      }

      if (launchResult.outcome === "returned_from_app") {
        await reconcileReturnedPayment(
          launchResult.appLabel,
          launchResult.cancelled,
          launchResult.upiCallbackStatus,
        );
        return;
      }

      pendingExternalLaunchRef.current = { appLabel: launchResult.appLabel };
      setPendingNotice(
        `Opened ${launchResult.appLabel} for ${formatINR(activeIntent.final_payable_amount)} (Ref ${activeIntent.razorpay_order_id}). Returning to AgriNest does not mark this order Paid—complete payment there and verify status on return.`,
      );
    } catch (err) {
      setSuccess("");
      setPendingNotice("");
      setError(err instanceof Error ? err.message : `Unable to open ${app.label}.`);
    } finally {
      setLaunchingAppId(null);
    }
  }

  async function openPickupDirections(lat?: number | null, lng?: number | null, location?: string) {
    const target =
      lat != null && lng != null
        ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
        : location
          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`
          : "";
    if (!target) return;
    await Linking.openURL(target).catch(() => setError("Unable to open Maps."));
  }

  if (orderQuery.isLoading) return <LoadingView label="Loading order..." />;
  if (orderQuery.isError || !orderQuery.data) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg, flex: 1 }]}>
        <ErrorBanner message={orderQuery.error instanceof Error ? orderQuery.error.message : "Order not found."} />
      </View>
    );
  }

  const paymentConfig = paymentConfigQuery.data;
  const order = orderQuery.data;
  const tone = orderStatusTone(order.status, colors);
  const payTone = orderStatusTone(order.payment_status, colors);
  const payableAmount = order.final_payable_amount || order.total_price;
  const activeRzOrderId = rzOrderId || order.razorpay_order_id;
  const isBuyer = order.user_role === "buyer";
  const isSeller = order.user_role === "seller";
  const canPayOnline =
    isBuyer &&
    order.payment_method === "online_upi" &&
    order.payment_status !== "paid" &&
    order.payment_status !== "refunded" &&
    !["rejected", "cancelled"].includes(order.status);
  const canConfirmPickup =
    isSeller &&
    order.payment_method === "pay_at_pickup" &&
    order.payment_status !== "paid" &&
    !["pending", "rejected", "cancelled"].includes(order.status);
  const canRefund = isSeller && order.payment_method === "online_upi" && order.payment_status === "paid";

  return (
    <ScrollView
      contentContainerStyle={[styles.container, { backgroundColor: colors.bg }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={orderQuery.isRefetching}
          onRefresh={() => void orderQuery.refetch()}
          tintColor={colors.primary}
        />
      }
    >
      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <Card style={styles.card}>
        <Text style={[styles.title, { color: colors.text }]}>{order.listing_title}</Text>
        <Text style={[styles.meta, { color: colors.textMuted }]}>
          {isBuyer ? `Seller: ${order.seller_name}` : `Buyer: ${order.buyer_name}`}
          {isBuyer && order.seller_phone ? ` • ${order.seller_phone}` : ""}
          {isSeller && order.buyer_email ? ` • ${order.buyer_email}` : ""}
        </Text>
        <View style={styles.badges}>
          <Badge label={order.status_label || humanize(order.status)} bg={tone.bg} fg={tone.fg} />
          <Badge
            label={`${order.payment_method_label || humanize(order.payment_method)} • ${order.payment_status_label || humanize(order.payment_status)}`}
            bg={payTone.bg}
            fg={payTone.fg}
          />
        </View>

        <View style={[styles.priceBox, { borderTopColor: colors.border }]}>
          <Row label="Quantity" value={`${order.quantity} ${order.listing_unit}`} />
          <Row label="Unit price" value={formatINR(order.unit_price)} />
          <Row label="Subtotal" value={formatINR(order.total_price)} />
          {Number(order.discount_amount) > 0 ? (
            <Row label="Advance UPI discount" value={`-${formatINR(order.discount_amount)}`} />
          ) : null}
          <Row label="Total payable" value={formatINR(payableAmount)} strong />
        </View>

        {order.pickup_date ? (
          <Text style={[styles.detailLine, { color: colors.textSecondary }]}>
            Scheduled Pickup: {formatDate(order.pickup_date)}
            {order.pickup_time_slot ? ` (${order.pickup_time_slot})` : ""}
          </Text>
        ) : null}
        {order.listing_location ? (
          <Text style={[styles.detailLine, { color: colors.textSecondary }]}>
            Pickup Location: {order.listing_location}
          </Text>
        ) : null}
        {order.delivery_location ? (
          <Text style={[styles.detailLine, { color: colors.textSecondary }]}>
            Delivery: {order.delivery_location}
          </Text>
        ) : null}
        {order.contact_phone ? (
          <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Phone: {order.contact_phone}</Text>
        ) : null}
        {order.notes ? (
          <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Notes: {order.notes}</Text>
        ) : null}
        {order.status_note ? (
          <Text style={[styles.detailLine, { color: colors.textSecondary }]}>
            Latest Status Note: {order.status_note}
          </Text>
        ) : null}
        {order.pickup_verified_at ? (
          <Text style={[styles.detailLine, { color: colors.success, fontWeight: "700" }]}>
            Collected &amp; OTP Verified: {formatDateTime(order.pickup_verified_at)}
          </Text>
        ) : null}
        {order.rejection_reason ? (
          <View style={[styles.rejectBox, { backgroundColor: colors.dangerSoft }]}>
            <Text style={{ fontSize: 13, color: colors.danger, fontWeight: "600" }}>
              Rejection reason: {order.rejection_reason}
            </Text>
          </View>
        ) : null}

        {order.listing_location || (order.listing_latitude != null && order.listing_longitude != null) ? (
          <Pressable
            onPress={() =>
              void openPickupDirections(
                order.listing_latitude,
                order.listing_longitude,
                order.listing_location,
              )
            }
            style={[styles.mapLink, { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft }]}
          >
            <MapPin size={15} color={colors.primary} />
            <Text style={{ fontSize: 13, fontWeight: "700", color: colors.primary }}>
              Navigate to Pickup Point
            </Text>
          </Pressable>
        ) : null}
      </Card>

      {/* Payment History & Reference Card */}
      <Card style={styles.card}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Payment Status &amp; Details</Text>
        <View style={{ gap: 6 }}>
          <Row label="Method" value={order.payment_method_label || humanize(order.payment_method)} />
          <Row label="Status" value={order.payment_status_label || humanize(order.payment_status)} />
          {order.razorpay_order_id ? <Row label="Razorpay Order" value={order.razorpay_order_id} /> : null}
          {order.razorpay_payment_id ? <Row label="Payment ID" value={order.razorpay_payment_id} /> : null}
          {order.paid_at ? <Row label="Paid At" value={formatDateTime(order.paid_at)} /> : null}
          {order.payment_failure_reason ? (
            <View style={[styles.rejectBox, { backgroundColor: colors.dangerSoft, marginTop: 4 }]}>
              <Text style={{ fontSize: 12, color: colors.danger, fontWeight: "600" }}>
                Failure reason: {order.payment_failure_reason}
              </Text>
            </View>
          ) : null}
          {order.payment_status === "refunded" ? (
            <>
              <Row label="Refund Amount" value={formatINR(order.refund_amount)} />
              {order.refund_id ? <Row label="Refund ID" value={order.refund_id} /> : null}
              {order.refunded_at ? <Row label="Refunded At" value={formatDateTime(order.refunded_at)} /> : null}
              {order.refund_reason ? <Row label="Refund Reason" value={order.refund_reason} /> : null}
            </>
          ) : null}
        </View>
      </Card>

      {/* Buyer Pickup OTP Card */}
      {isBuyer && order.pickup_otp && !order.pickup_verified_at ? (
        <Card style={[styles.card, { borderColor: colors.primaryBorder }]}>
          <View style={styles.payHeader}>
            <KeyRound size={18} color={colors.primary} />
            <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
              Your Pickup OTP
            </Text>
          </View>
          <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 4 }]}>
            Share this 6-digit code with the seller when collecting your produce.
          </Text>
          <View style={[styles.otpDisplay, { backgroundColor: colors.primarySoft }]}>
            <Text style={[styles.otpDigits, { color: colors.primaryDark }]}>{order.pickup_otp}</Text>
          </View>
        </Card>
      ) : null}

      {/* Seller Verify Pickup OTP Card */}
      {isSeller && order.has_pickup_otp && !order.pickup_verified_at ? (
        <Card style={styles.card}>
          <View style={styles.payHeader}>
            <KeyRound size={18} color={colors.primary} />
            <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
              Verify Buyer Pickup OTP
            </Text>
          </View>
          <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 4 }]}>
            Enter the 6-digit OTP shown on the buyer&apos;s screen to mark the order collected.
          </Text>
          <TextField
            label="6-digit Pickup OTP"
            value={otpInput}
            onChangeText={setOtpInput}
            keyboardType="number-pad"
            maxLength={6}
            placeholder="e.g. 482910"
          />
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Button
              label="Verify & Complete"
              loading={verifyOtpMutation.isPending}
              disabled={otpInput.trim().length !== 6}
              onPress={() => verifyOtpMutation.mutate(otpInput.trim())}
              style={{ flex: 1 }}
            />
            <Button
              label="Regenerate"
              variant="secondary"
              compact
              loading={regenOtpMutation.isPending}
              onPress={() => regenOtpMutation.mutate()}
            />
          </View>
        </Card>
      ) : null}

      {/* Buyer UPI Payment Section */}
      {canPayOnline ? (
        <Card style={styles.card}>
          <View style={styles.payHeader}>
            <Smartphone size={18} color={colors.primary} />
            <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>Pay with UPI</Text>
          </View>
          <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 4 }]}>
            Amount due: {formatINR(payableAmount)}
            {activeRzOrderId ? ` • Ref ${activeRzOrderId}` : ""}
          </Text>

          {paymentConfigQuery.isError ? (
            <View style={[styles.rejectBox, { backgroundColor: colors.dangerSoft, marginTop: 0, marginBottom: spacing.md }]}>
              <Text style={{ fontSize: 12, color: colors.danger, fontWeight: "600" }}>
                Unable to verify server payment configuration right now. Pull to refresh before initiating UPI payment.
              </Text>
            </View>
          ) : null}

          {paymentConfig && !paymentConfig.online_upi_enabled ? (
            <View style={[styles.rejectBox, { backgroundColor: colors.warningSoft, marginTop: 0, marginBottom: spacing.md }]}>
              <Text style={{ fontSize: 12, color: colors.warning, fontWeight: "600" }}>
                Razorpay payment gateway is not configured on the backend server yet (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET missing). Ask the seller to accept Pay at Pickup or configure Razorpay keys on Render.
              </Text>
            </View>
          ) : null}

          {paymentConfig?.online_upi_enabled && !paymentConfig.direct_upi_enabled && !paymentIntent?.merchant_upi_id ? (
            <View style={[styles.rejectBox, { backgroundColor: colors.warningSoft, marginTop: 0, marginBottom: spacing.md }]}>
              <Text style={{ fontSize: 12, color: colors.warning, fontWeight: "600" }}>
                {paymentConfig.upi_config_issue ||
                  "Direct UPI requires a real Seller UPI ID in Profile Settings or MERCHANT_UPI_ID on the backend server."}
              </Text>
            </View>
          ) : null}

          {pendingNotice ? (
            <View style={[styles.rejectBox, { backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primaryBorder, marginTop: 0, marginBottom: spacing.md }]}>
              <Text style={{ fontSize: 12, color: colors.primaryDark, fontWeight: "600" }}>
                {pendingNotice}
              </Text>
            </View>
          ) : null}

          {upiDiagnosticText ? (
            <Text style={{ fontSize: 11, color: colors.textMuted, marginBottom: spacing.sm }}>
              UPI Diagnostics: {upiDiagnosticText}
            </Text>
          ) : null}

          <Button
            label={activeRzOrderId ? "Refresh Razorpay session" : "Initialize Razorpay payment"}
            variant="secondary"
            loading={paymentMutation.isPending}
            disabled={paymentConfig?.online_upi_enabled === false || Boolean(launchingAppId)}
            onPress={() => paymentMutation.mutate()}
            style={{ marginBottom: spacing.md }}
          />

          <View style={styles.upiGrid}>
            {UPI_APPS.map((app) => {
              const isDisabled = paymentConfig?.online_upi_enabled === false || Boolean(launchingAppId);
              const isLaunchingThis = launchingAppId === app.id;
              return (
                <Pressable
                  key={app.id}
                  disabled={isDisabled}
                  accessibilityRole="button"
                  accessibilityLabel={`Pay with ${app.label}`}
                  accessibilityState={{ disabled: isDisabled, busy: isLaunchingThis }}
                  style={({ pressed }) => [
                    styles.upiBtn,
                    { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft },
                    isDisabled && { opacity: 0.5 },
                    pressed && !isDisabled && { opacity: 0.75 },
                  ]}
                  onPress={() => void handlePressUpiApp(app)}
                >
                  <Text style={{ fontSize: 13, fontWeight: "700", color: colors.primaryDark }}>
                    {isLaunchingThis ? `Opening ${app.label}...` : app.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.md }}>
            <Button
              label="Check Payment Status"
              variant="secondary"
              compact
              loading={orderQuery.isRefetching}
              onPress={() => void reconcileReturnedPayment("UPI", false)}
              style={{ flex: 1 }}
            />
            {activeRzOrderId ? (
              <Button
                label="Verify Razorpay ID"
                variant="ghost"
                compact
                onPress={() => setVerifyOpen((v) => !v)}
                style={{ flex: 1 }}
              />
            ) : null}
            <Button
              label="Mark Failed / Cancelled"
              variant="ghost"
              compact
              loading={failPayMutation.isPending}
              onPress={() => failPayMutation.mutate("UPI payment cancelled or failed by user.")}
              style={{ flex: 1 }}
            />
          </View>

          {verifyOpen && activeRzOrderId ? (
            <View style={{ marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: spacing.sm }}>
                <ShieldCheck size={15} color={colors.primary} />
                <Text style={{ fontSize: 13, fontWeight: "700", color: colors.text }}>
                  Server-Verified Razorpay Signature Check
                </Text>
              </View>
              <TextField
                label="Razorpay Payment ID"
                value={rzPaymentId}
                onChangeText={setRzPaymentId}
                autoCapitalize="none"
                placeholder="pay_..."
              />
              <TextField
                label="Razorpay Signature"
                value={rzSignature}
                onChangeText={setRzSignature}
                autoCapitalize="none"
                placeholder="HMAC signature"
              />
              <Button
                label="Verify Payment"
                compact
                loading={verifyPayMutation.isPending}
                disabled={!rzPaymentId.trim() || !rzSignature.trim()}
                onPress={() => verifyPayMutation.mutate(activeRzOrderId)}
              />
            </View>
          ) : null}
        </Card>
      ) : null}

      {/* Seller Confirm Pickup Payment */}
      {canConfirmPickup ? (
        <Card style={styles.card}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Pay at Pickup</Text>
          <Text style={[styles.helperText, { color: colors.textMuted }]}>
            Mark this order as Paid once you receive {formatINR(payableAmount)} from the buyer.
          </Text>
          <Button
            label="Confirm pickup payment received"
            loading={pickupPayMutation.isPending}
            onPress={() => pickupPayMutation.mutate()}
          />
        </Card>
      ) : null}

      {/* Seller Issue Refund */}
      {canRefund ? (
        <Card style={styles.card}>
          <View style={styles.payHeader}>
            <RotateCcw size={17} color={colors.warning} />
            <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>Refund Payment</Text>
          </View>
          <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 4 }]}>
            Issue a full or partial Razorpay refund (up to {formatINR(payableAmount)}) back to the buyer.
          </Text>
          <TextField
            label="Refund amount ₹ (leave blank for full refund)"
            value={refundAmount}
            onChangeText={setRefundAmount}
            keyboardType="decimal-pad"
            placeholder={payableAmount}
          />
          <TextField
            label="Refund reason (optional)"
            value={refundReason}
            onChangeText={setRefundReason}
            placeholder="Seller issued refund."
          />
          <Button
            label="Issue Razorpay Refund"
            variant="danger"
            compact
            loading={refundMutation.isPending}
            onPress={() => {
              const finalAmt = refundAmount.trim() || payableAmount;
              Alert.alert("Issue refund?", `Refund ${formatINR(finalAmt)} to ${order.buyer_name}?`, [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Issue Refund",
                  style: "destructive",
                  onPress: () =>
                    refundMutation.mutate({
                      ...(refundAmount.trim() ? { amount: refundAmount.trim() } : {}),
                      reason: refundReason.trim() || "Seller issued refund.",
                    }),
                },
              ]);
            }}
          />
        </Card>
      ) : null}

      {/* Status Actions */}
      {order.allowed_next_statuses.length > 0 ? (
        <Card style={styles.card}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Update order status</Text>
          {order.allowed_next_statuses.includes("rejected") ? (
            <TextField
              label="Rejection reason (required if rejecting)"
              value={rejectReason}
              onChangeText={setRejectReason}
              placeholder="Out of stock, quality issue..."
            />
          ) : null}
          {isSeller ? (
            <TextField
              label="Status note (optional)"
              value={statusNote}
              onChangeText={setStatusNote}
              placeholder="Packing complete, ready at north gate..."
            />
          ) : null}
          <View style={styles.actionsWrap}>
            {order.allowed_next_statuses.map((next) => {
              const isDanger = next === "rejected" || next === "cancelled";
              return (
                <Button
                  key={next}
                  label={next === "accepted" ? "Approve order" : humanize(next)}
                  variant={isDanger ? "danger" : "primary"}
                  compact
                  loading={statusMutation.isPending}
                  onPress={() => {
                    if (next === "rejected" && !rejectReason.trim()) {
                      setError("Please enter a rejection reason before rejecting.");
                      return;
                    }
                    statusMutation.mutate({
                      status: next,
                      rejection_reason: next === "rejected" ? rejectReason.trim() : undefined,
                      note: statusNote.trim() || undefined,
                    });
                  }}
                />
              );
            })}
          </View>
        </Card>
      ) : null}

      {/* History Timeline */}
      <Card style={styles.card}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Order timeline</Text>
        {order.status_history.length === 0 ? (
          <Text style={[styles.helperText, { color: colors.textMuted }]}>No history entries yet.</Text>
        ) : (
          order.status_history.map((entry) => (
            <View key={entry.id} style={[styles.timelineRow, { borderBottomColor: colors.border }]}>
              <CheckCircle2 size={16} color={colors.primary} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }}>{entry.to_status_label}</Text>
                {entry.note ? (
                  <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>{entry.note}</Text>
                ) : null}
                <Text style={{ fontSize: 11, color: colors.textLight, marginTop: 2 }}>
                  {entry.changed_by_name} • {formatDateTime(entry.created_at)}
                </Text>
              </View>
            </View>
          ))
        )}
      </Card>
    </ScrollView>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.priceRow}>
      <Text style={{ fontSize: 13, color: strong ? colors.text : colors.textMuted, fontWeight: strong ? "700" : "400" }}>
        {label}
      </Text>
      <Text style={{ fontSize: strong ? 17 : 14, fontWeight: strong ? "800" : "600", color: strong ? colors.primary : colors.text }}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, paddingBottom: 40 },
  card: { marginBottom: spacing.lg },
  title: { fontSize: 21, fontWeight: "800" },
  meta: { fontSize: 13, marginTop: 2 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: spacing.md },
  priceBox: { borderTopWidth: 1, paddingTop: spacing.md, gap: 6 },
  priceRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  detailLine: { fontSize: 13, marginTop: 8 },
  rejectBox: { marginTop: spacing.md, padding: spacing.md, borderRadius: radius.sm },
  mapLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: spacing.md,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  otpDisplay: {
    paddingVertical: 14,
    borderRadius: radius.md,
    alignItems: "center",
  },
  otpDigits: { fontSize: 28, fontWeight: "800", letterSpacing: 6 },
  payHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  sectionTitle: { fontSize: 15, fontWeight: "700", marginBottom: 6 },
  helperText: { fontSize: 12, marginBottom: spacing.md },
  upiGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  upiBtn: {
    width: "48%",
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: "center",
  },
  actionsWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  timelineRow: { flexDirection: "row", gap: 10, paddingVertical: 8, borderBottomWidth: 1 },
});
