// Aakash Bank's logo (fictional bank). "Aakash" means sky: a sun rising over the horizon, in a sky-blue tile.
export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
      <defs>
        <linearGradient id="aakash-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1f5eff" />
          <stop offset="1" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="10" fill="url(#aakash-sky)" />
      <circle cx="20" cy="25" r="7" fill="#ffd166" />
      <rect x="0" y="25" width="40" height="15" fill="url(#aakash-sky)" />
      <path d="M6 25.5 H34" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M11 31 H29" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".75" />
      <path d="M16 36 H24" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".5" />
    </svg>
  );
}

export function Logo({ href = "/", size = 30, suffix }: { href?: string; size?: number; suffix?: string }) {
  return (
    <a className="logo" href={href} aria-label="Aakash Bank home">
      <LogoMark size={size} />
      <span className="wordmark">
        Aakash<span>Bank</span>
      </span>
      {suffix && <span className="logo-suffix">{suffix}</span>}
    </a>
  );
}
