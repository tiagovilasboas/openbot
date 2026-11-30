import type { UsageCopy } from "./usage-copy.ts";
import { callsWithoutCostOf, type UsageCounts } from "./usage-counts.ts";
import { costText } from "./usage-format.ts";

/** Input and output tokens of a set of replies, then its USD when the provider gave one. */
export function UsageTokens({
  copy,
  format,
  totals,
}: {
  copy: UsageCopy;
  format: (value: number) => string;
  totals: UsageCounts;
}) {
  const cost = costText(copy, totals);
  return (
    <span className="tabular-nums">
      {format(totals.inputTokens)} {copy.input} · {format(totals.outputTokens)}{" "}
      {copy.output}
      {cost !== null && <span className="text-muted"> · {cost}</span>}
    </span>
  );
}

/** Says how many replies came without a USD figure, when any did. */
export function UsageCostGap({
  copy,
  totals,
}: {
  copy: UsageCopy;
  totals: UsageCounts;
}) {
  const missing = callsWithoutCostOf(totals);
  // With no figure at all the line says so already; this is for partial cost.
  if (missing === 0 || totals.costUsd === undefined) return null;
  return (
    <p className="text-xs text-subtle md:text-[13px]">
      {copy.costMissing(missing)}
    </p>
  );
}
