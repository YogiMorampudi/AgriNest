import Link from "next/link";

export default function TermsPage() {
  return (
    <main className="auth-page">
      <Link href="/" className="auth-brand"><span className="auth-brand-mark">✦</span><span>agri<span>nest</span></span></Link>
      <article className="policy-card">
        <p className="auth-eyebrow">LEGAL INFORMATION</p>
        <h1>Terms of service</h1>
        <p className="policy-notice">Starter copy for development. Have qualified counsel review and replace it before public launch.</p>
        <h2>Using AgriNest</h2>
        <p>AgriNest provides tools for organizing farm operations. You are responsible for keeping your account credentials secure and for the accuracy and lawful use of information you submit.</p>
        <h2>Acceptable use</h2>
        <p>Do not misuse the service, attempt to access another person&apos;s account or farm records, or interfere with the availability or security of the platform.</p>
        <h2>Availability and changes</h2>
        <p>Features may change as the service develops. Do not rely on preview figures as financial, agricultural, or operational advice.</p>
        <h2>Questions</h2>
        <p>Before launch, publish an organization-controlled contact address and final terms here.</p>
        <Link className="policy-back" href="/register">Return to account creation</Link>
      </article>
    </main>
  );
}
