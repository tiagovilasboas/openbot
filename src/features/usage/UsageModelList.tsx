import type { UsageCopy } from "./usage-copy.ts";
import { callsWithoutCostOf, type ModelUsage } from "./usage-counts.ts";
import { modelLabel } from "./usage-format.ts";
import { UsageTokens } from "./UsageCost.tsx";

/**
 * The models of a period, one per row: id, replies, tokens and the USD the
 * provider reported ("not reported" when it gave none).
 */
export function UsageModelList({
  copy,
  format,
  models,
  label,
}: {
  copy: UsageCopy;
  format: (value: number) => string;
  models: readonly ModelUsage[];
  /** Accessible name of the list. */
  label: string;
}) {
  if (models.length === 0) {
    return (
      <p className="text-xs text-subtle md:text-[13px]">
        {copy.noRepliesInPeriod}
      </p>
    );
  }
  return (
    <ul aria-label={label} className="flex flex-col gap-1.5">
      {models.map((entry) => (
        <li
          key={entry.model}
          className="flex flex-col gap-0.5 rounded-xl bg-background/60 px-2.5 py-1.5"
        >
          <span
            className={`break-all text-xs font-medium md:text-[13px] ${
              entry.model === "" ? "text-muted" : "text-foreground"
            }`}
          >
            {modelLabel(copy, entry.model)}
          </span>
          <span className="text-xs text-foreground md:text-[13px]">
            <UsageTokens copy={copy} format={format} totals={entry} />
            <span className="text-muted"> · {copy.replies(entry.calls)}</span>
            {entry.costUsd !== undefined && callsWithoutCostOf(entry) > 0 && (
              <span className="text-subtle">
                {" "}
                · {copy.costMissing(callsWithoutCostOf(entry))}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
