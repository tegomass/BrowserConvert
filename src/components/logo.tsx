/** An index tab on a folder edge. */
export function Logo({ className = "h-6 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 24" className={className} aria-hidden>
      <path d="M2 6.5a2 2 0 0 1 2-2h7l2.5 3H24a2 2 0 0 1 2 2V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z" fill="currentColor" />
      <rect x="15" y="1.5" width="9" height="5" rx="1.5" fill="var(--stamp)" />
    </svg>
  )
}
