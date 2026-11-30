import type { UsageCopy } from "./usage-copy.ts";
import type { OriginUsage } from "./usage-origin.ts";
import { UsageTokens } from "./UsageCost.tsx";

/** The origins of a period, one per row: calls, tokens and the USD reported. */
export function UsageOriginList({
  copy,
  format,
  origins,
}: {
  copy: UsageCopy;
  format: (value: number) => string;
  origins: readonly OriginUsage[];
}) {
  if (origins.length === 0) {
    return (
      <p className="text-xs text-subtle md:text-[13px]">
        {copy.noRepliesInPeriod}
      </p>
    );
  }
  return (
    <ul aria-label={copy.byOriginTitle} className="flex flex-col gap-1.5">
      {origins.map(({ origin, totals }) => (
        <li
          key={origin}
          className="flex flex-col gap-0.5 rounded-xl bg-background/60 px-2.5 py-1.5"
        >
          <span className="text-xs font-medium text-foreground md:text-[13px]">
            {copy.originLabel[origin]}
          </span>
          <span className="text-xs text-foreground md:text-[13px]">
            <UsageTokens copy={copy} format={format} totals={totals} />
            <span className="text-muted"> · {copy.replies(totals.calls)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
