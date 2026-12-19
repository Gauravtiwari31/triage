/** Three bars, longest first: triage is putting the worst on top. */
export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2 text-base font-semibold text-white">
      <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4">
        <path d="M0 1h16v3.5H0z" className="fill-[#ef4444]" />
        <path d="M0 6.25h11v3.5H0z" className="fill-[#f97316]" />
        <path d="M0 11.5h6V15H0z" className="fill-sev3" />
      </svg>
      Triage
    </span>
  );
}
