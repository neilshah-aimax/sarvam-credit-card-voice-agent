export default function StaffLogin({ searchParams }: { searchParams: { next?: string; error?: string } }) {
  return (
    <main className="wrap" style={{ maxWidth: 420 }}>
      <h1>Staff sign-in</h1>
      <p className="muted">The staff console (CRM, call records, live monitor and analytics) is protected with a passcode.</p>
      {searchParams.error && <div className="error">Incorrect passcode.</div>}
      <form method="post" action="/api/staff-login" className="typebox">
        <input type="password" name="code" placeholder="Passcode" autoFocus />
        <input type="hidden" name="next" value={searchParams.next ?? "/console"} />
        <button className="btn primary" type="submit">Sign in</button>
      </form>
    </main>
  );
}
