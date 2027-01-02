export function Ring({ pct, color }: { pct: number; color: string }) {
  const r = 26,
    c = 2 * Math.PI * r
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" className="shrink-0">
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--border)" strokeWidth="6" />
      <circle cx="32" cy="32" r={r} fill="none" stroke={color} strokeWidth="6" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} transform="rotate(-90 32 32)" strokeLinecap="round" />
      <text x="32" y="37" textAnchor="middle" fontSize="14" fill="var(--text)" fontWeight="700">
        {Math.round(pct)}%
      </text>
    </svg>
  )
}
