// A checklist whose three lines join up into an S. The app icons are drawn from
// the same shapes in scripts/icons.mjs.
export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0">
      <rect width="64" height="64" rx="15" fill="var(--fg)" />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 20l4.5 4.5 8-9.5" stroke="var(--logo-accent)" strokeWidth="4.8" />
        <path d="M52.5 19.5h-15a7 7 0 0 0 0 14h8a7 7 0 0 1 0 14h-16" stroke="var(--bg)" strokeWidth="5" />
      </g>
      <circle cx="16.5" cy="33.5" r="3.7" fill="var(--bg)" />
      <circle cx="16.5" cy="47.5" r="3.7" fill="var(--bg)" />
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
