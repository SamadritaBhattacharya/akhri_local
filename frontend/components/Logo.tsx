/** The mark: a local train as the middle of a dumbbell, with the name beside it. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`khand inline-flex items-center gap-2 whitespace-nowrap font-bold leading-none text-cream ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a tiny drawing, nothing to optimise */}
      <img src="/logo.svg" alt="" width={96} height={66} className="h-[1.7em] w-auto" /><span>Akhri <span className="text-signal">Local</span></span>
    </span>
  );
}
