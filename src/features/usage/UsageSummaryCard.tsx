"use client";

import type { UsagePeriod } from "./usage-aggregate.ts";
import type { UsageCopy } from "./usage-copy.ts";
import type { UsageTotals } from "./usage-counts.ts";
import { costText } from "./usage-format.ts";
import { UsageCostGap, UsageTokens } from "./UsageCost.tsx";

interface UsageSummaryCardProps {
  copy: UsageCopy;
  format: (value: number) => string;
  period: UsagePeriod;
  total: UsageTotals;
  /** What every bot used in `period`. */
  inPeriod: UsageTotals;
}

/** Consolidated usage and cost summary across every bot. */
export function UsageSummaryCard({
  copy,
  format,
  period,
  total,
  inPeriod,
}: UsageSummaryCardProps) {
  const cost = costText(copy, inPeriod);
  return (
    <div className="flex flex-col gap-1.5 rounded-2xl border border-border bg-surface px-3 py-2.5 md:gap-2 md:p-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="text-sm font-semibold text-foreground md:text-[15px]">
          {copy.overallTotal}
        </h4>
        {cost !== null && (
          <span
            className={`text-right tabular-nums text-foreground ${
              inPeriod.costUsd !== undefined
                ? "text-base font-semibold md:text-lg"
                : "text-xs md:text-[13px]"
            }`}
          >
            {cost}
          </span>
        )}
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs md:gap-x-4 md:gap-y-1 md:text-[13px]">
        <dt className="text-muted">{copy.total}</dt>
        <dd className="text-foreground">
          <UsageTokens copy={copy} format={format} totals={total} />
          <span className="text-muted"> · {copy.replies(total.calls)}</span>
        </dd>
        {period !== "all" && (
          <>
            <dt className="text-muted">{copy.periodLabel[period]}</dt>
            <dd className="text-foreground">
              <UsageTokens copy={copy} format={format} totals={inPeriod} />
              <span className="text-muted">
                {" "}
                · {copy.replies(inPeriod.calls)}
              </span>
            </dd>
          </>
        )}
      </dl>
      <UsageCostGap copy={copy} totals={inPeriod} />
      <p className="text-xs text-subtle md:text-[13px]">{copy.costNote}</p>

      {total.callsWithoutUsage > 0 && (
        <p className="text-xs text-subtle md:text-[13px]">
          {copy.withoutData(total.callsWithoutUsage)}
        </p>
      )}
    </div>
  );
}
