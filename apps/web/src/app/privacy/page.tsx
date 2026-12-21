import Link from "next/link";

export default function PrivacyPage() {
  return (
    <main className="auth-page">
      <Link href="/" className="auth-brand"><span className="auth-brand-mark">✦</span><span>agri<span>nest</span></span></Link>
      <article className="policy-card">
        <p className="auth-eyebrow">LEGAL INFORMATION</p>
        <h1>Privacy notice</h1>
        <p className="policy-notice">Starter copy for development. Complete a privacy review and replace this notice before public launch.</p>
        <h2>Information used</h2>
        <p>Account details such as your name, email, phone number, country, and region are used to provide and secure your account. Farm records you choose to add are available only to authorized account members.</p>
        <h2>Security and retention</h2>
        <p>AgriNest uses password hashing, access controls, and secure session credentials. Account and operational data are retained as needed to provide the service and meet applicable obligations; final retention periods must be documented before launch.</p>
        <h2>Your choices</h2>
        <p>You can update your profile details in account settings. Publish the organization&apos;s privacy contact and data-request process here before launch.</p>
        <h2>Service providers</h2>
        <p>Email delivery, hosting, database, and cache providers may process information on AgriNest&apos;s behalf when configured by the service operator.</p>
        <Link className="policy-back" href="/register">Return to account creation</Link>
      </article>
    </main>
  );
}
