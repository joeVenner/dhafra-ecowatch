/**
 * Brand mark: a sun over two dunes, in the app's own palette. Decorative only: the app
 * name is always written next to it, so it is hidden from screen readers.
 * Kept in sync with app/icon.svg (the favicon).
 */
export function BrandMark({ className = "h-10 w-10" }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" className={className}>
      <rect width="64" height="64" rx="14" fill="#1c1917" />
      <circle cx="40" cy="24" r="9" fill="#f5b301" />
      <path d="M0 46 C14 34 26 34 38 42 C46 47 54 46 64 40 V64 H0 Z" fill="#f7f1e3" />
      <path d="M0 54 C16 46 30 47 44 54 C52 58 58 58 64 56 V64 H0 Z" fill="#166534" />
    </svg>
  );
}
