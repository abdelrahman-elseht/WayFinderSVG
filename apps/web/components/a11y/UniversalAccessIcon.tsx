// Owns: the universal-access figure (a person with open arms in a circle), the mark of Accessibility, drawn like a lucide icon (24 box, width 2,
// round caps). Lucide has only PersonStanding and the wheelchair, and the wheelchair belongs to Low reach.
// Does not own: where it is shown (QuickActions.tsx).
export function UniversalAccessIcon({ size = 24 }: { size?: number }) {
  return <svg className="lucide icon-universal-access" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <circle cx="12" cy="12" r="10" />
    <circle cx="12" cy="7" r="1" />
    <path d="m7 10 5 1 5-1" />
    <path d="M12 11v3" />
    <path d="m9 18 3-4 3 4" />
  </svg>;
}
