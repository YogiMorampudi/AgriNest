import Link from "next/link";

export default function TermsPage() {
  return (
    <main className="auth-page">
      <Link href="/" className="auth-brand"><span className="auth-brand-mark">✦</span><span>agri<span>nest</span></span></Link>
      <article className="policy-card">
        <p className="auth-eyebrow">LEGAL INFORMATION · EFFECTIVE 2026</p>
        <h1>AgriNest Terms of Service</h1>
        <p className="policy-notice">
          By creating an AgriNest account or using the AgriNest web and Android apps, you agree to these terms.
        </p>

        <h2>1. Using AgriNest</h2>
        <p>
          AgriNest provides farm operations management and direct agricultural produce marketplace tools. You are
          responsible for maintaining the confidentiality of your account credentials and for the accuracy, pricing,
          and lawful ownership of listings, farm records, and payment details you submit.
        </p>

        <h2>2. Marketplace Orders &amp; Payments</h2>
        <p>
          Buyers and sellers are responsible for accurate produce quantities, pickup schedules, and OTP verification
          at collection. Online UPI orders remain Pending until verified by backend payment confirmation or webhook;
          sellers confirm receipt when fulfilling Pay at Pickup orders.
        </p>

        <h2>3. Acceptable Use</h2>
        <p>
          Do not misuse the platform, submit misleading listings or fraudulent payment references, attempt unauthorized
          access to another user&apos;s farm or order data, or interfere with platform availability and security controls.
        </p>

        <h2>4. Account Termination &amp; Privacy</h2>
        <p>
          Accounts violating safety or marketplace integrity may be suspended. You may permanently delete your account
          at any time inside the app or via{" "}
          <Link className="policy-back" style={{ marginTop: 0 }} href="/delete-account">/delete-account</Link>. Review
          our{" "}
          <Link className="policy-back" style={{ marginTop: 0 }} href="/privacy">Privacy Policy</Link> for data
          handling details.
        </p>

        <Link className="policy-back" href="/register">Return to account creation</Link>
      </article>
    </main>
  );
}
