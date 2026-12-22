export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0">
      <rect width="64" height="64" rx="15" fill="var(--fg)" />
      <text x="31" y="47" textAnchor="middle" fontFamily="'Playfair Display Variable', Georgia, serif" fontWeight="500" fontSize="40" fill="var(--bg)">
        S
      </text>
      <path d="M36 12.5 L43.5 7.5" stroke="var(--accent)" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={className} style={{ fontFamily: "'Playfair Display Variable', Georgia, serif", fontWeight: 500, letterSpacing: "0.09em" }}>
      STUDIÉ
    </span>
  );
}
