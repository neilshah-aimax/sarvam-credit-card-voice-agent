export default function StaffLogin({ searchParams }: { searchParams: { next?: string; error?: string } }) {
  return (
    <main className="wrap" style={{ maxWidth: 420 }}>
      <h1>Staff sign-in</h1>
      <p className="muted">The CRM and transcripts are protected with a passcode for this demo.</p>
      {searchParams.error && <div className="error">Incorrect passcode.</div>}
      <form method="post" action="/api/staff-login" className="typebox">
        <input type="password" name="code" placeholder="Passcode" autoFocus />
        <input type="hidden" name="next" value={searchParams.next ?? "/crm"} />
        <button className="btn primary" type="submit">Sign in</button>
      </form>
    </main>
  );
}
