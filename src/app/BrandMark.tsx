/** The deck's hub diagram as a mark: the platform in the middle, a factory and a vendor on each side. */
export function BrandMark({ className = 'size-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <line x1="6" y1="16" x2="26" y2="16" className="stroke-brand" strokeWidth="2.5" />
      <circle cx="16" cy="16" r="7" className="fill-brand" />
      <circle cx="5" cy="16" r="4" className="fill-navy" />
      <circle cx="27" cy="16" r="4" className="fill-navy" />
      <path d="M13 17.5c0-3 2-5 5.5-5.2-.2 3.4-2.3 5.6-5.5 5.2Z" className="fill-on-brand" />
    </svg>
  )
}
