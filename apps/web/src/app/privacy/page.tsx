import Link from "next/link";

export default function PrivacyPage() {
  return (
    <main className="auth-page">
      <Link href="/" className="auth-brand"><span className="auth-brand-mark">✦</span><span>agri<span>nest</span></span></Link>
      <article className="policy-card">
        <p className="auth-eyebrow">LEGAL INFORMATION · EFFECTIVE 2026</p>
        <h1>AgriNest Privacy Policy</h1>
        <p className="policy-notice">
          AgriNest respects your privacy and collects only the information needed to operate farm management,
          direct produce marketplace discovery, order fulfillment, and account security.
        </p>

        <h2>1. Information We Collect</h2>
        <p>
          <strong>Account &amp; Profile Details:</strong> Full name, email address, phone number, country,
          state/region, account role, and optional seller UPI ID when configured by sellers.
        </p>
        <p>
          <strong>Farm &amp; Marketplace Records:</strong> Farms, crops, growth stage logs, inventory items and stock
          movements, produce listings, buyer enquiries, orders, pickup schedules, and status notes you submit.
        </p>
        <p>
          <strong>Device Permissions (Optional &amp; User-Initiated):</strong> Camera and photo library access
          (`CAMERA`) to upload produce and farm photos; foreground location (`ACCESS_FINE_LOCATION` /
          `ACCESS_COARSE_LOCATION`) to sort nearby marketplace produce and open pickup directions; and notification
          permission (`POST_NOTIFICATIONS`) to deliver order status alerts via Expo push tokens.
        </p>

        <h2>2. How We Use Information &amp; Payments</h2>
        <p>
          Information is used strictly to authenticate sessions, isolate farm workspace access by role, match
          nearby buyers and sellers, generate pickup verification OTPs, and process order payments. Online UPI
          payments are processed and verified via Razorpay or user-initiated UPI app intents; AgriNest does not
          store card numbers, UPI PINs, or bank passwords, and never sells personal data.
        </p>

        <h2>3. Data Security &amp; Retention</h2>
        <p>
          Credentials use salted password hashing and encrypted mobile storage (`SecureStore`), and API traffic
          uses HTTPS. Data is retained only while your account remains active or as required for accounting and
          dispute records on completed orders.
        </p>

        <h2>4. Account &amp; Data Deletion</h2>
        <p>
          You can permanently delete your account immediately in the AgriNest app under{" "}
          <strong>Settings → Delete account</strong>, or submit an online deletion request at{" "}
          <Link className="policy-back" style={{ marginTop: 0 }} href="/delete-account">/delete-account</Link>.
          Deleting your account permanently removes your profile PII (name, email, phone number, location, UPI ID),
          revokes active sessions, deletes push tokens, notifications, bookmarks, and solo un-ordered farms/listings,
          and anonymizes historical counterparty order ledgers.
        </p>

        <h2>5. Service Providers &amp; Support</h2>
        <p>
          AgriNest uses trusted infrastructure providers for database hosting, transactional email delivery,
          payment verification (Razorpay), and push notification transport. Privacy inquiries or deletion support
          requests can also be initiated anytime via{" "}
          <Link className="policy-back" style={{ marginTop: 0 }} href="/delete-account">our account portal</Link>.
        </p>

        <Link className="policy-back" href="/register">Return to account creation</Link>
      </article>
    </main>
  );
}
