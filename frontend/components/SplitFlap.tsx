/** Station-board digits. Each one flips when it changes. */
export function SplitFlap({ value, pad = 2, label, className = "" }: { value: number; pad?: number; label: string; className?: string }) {
  const digits = String(Math.max(0, Math.floor(value))).padStart(pad, "0").split("");
  return (
    <span role="img" aria-label={`${label}: ${Math.floor(value)}`} className={`inline-flex gap-[.07em] ${className}`}>
      {digits.map((d, i) => <span key={i} aria-hidden className="flap"><span key={d}>{d}</span></span>)}
    </span>
  );
}
