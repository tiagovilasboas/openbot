"use client";

import type { UsageCopy } from "./usage-copy.ts";
import type { UsageTotals } from "./usage-record.ts";
import { formatUsd, UsageTokens } from "./UsageBotRow.tsx";

interface UsageSummaryCardProps {
  copy: UsageCopy;
  format: (value: number) => string;
  total: UsageTotals;
  lastSevenDays: UsageTotals;
}

/** Consolidated usage and cost summary across every bot. */
export function UsageSummaryCard({
  copy,
  format,
  total,
  lastSevenDays,
}: UsageSummaryCardProps) {
  return (
    <div className="flex flex-col gap-1.5 rounded-2xl border border-border bg-surface px-3 py-2.5 md:gap-2 md:p-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="text-sm font-semibold text-foreground md:text-[15px]">
          {copy.overallTotal}
        </h4>
        {total.costUsd !== undefined && total.costUsd > 0 && (
          <span className="text-base font-semibold tabular-nums text-foreground md:text-lg">
            {formatUsd(total.costUsd)}
          </span>
        )}
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs md:gap-x-4 md:gap-y-1 md:text-[13px]">
        <dt className="text-muted">{copy.total}</dt>
        <dd className="text-foreground">
          <UsageTokens copy={copy} format={format} totals={total} />
          <span className="text-muted"> · {copy.replies(total.calls)}</span>
        </dd>
        <dt className="text-muted">{copy.lastSevenDays}</dt>
        <dd className="text-foreground">
          <UsageTokens copy={copy} format={format} totals={lastSevenDays} />
          <span className="text-muted">
            {" "}
            · {copy.replies(lastSevenDays.calls)}
          </span>
        </dd>
      </dl>

      {total.callsWithoutUsage > 0 && (
        <p className="text-xs text-subtle md:text-[13px]">
          {copy.withoutData(total.callsWithoutUsage)}
        </p>
      )}
    </div>
  );
}
