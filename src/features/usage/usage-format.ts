import type { UsageCopy } from "./usage-copy.ts";
import type { UsageCounts } from "./usage-counts.ts";
import { callsWithoutCostOf } from "./usage-counts.ts";

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

/** Dollars with up to 4 decimals; a figure below $0.0001 is not shown as zero. */
export function formatUsd(costUsd: number): string {
  if (costUsd > 0 && costUsd < 0.0001) return "<$0.0001";
  return usdFormatter.format(costUsd);
}

/**
 * The cost of a set of replies, or null when there is nothing to say. A
 * figure appears only when the provider reported one; replies that came
 * without it are never counted as $0.
 */
export function costText(copy: UsageCopy, counts: UsageCounts): string | null {
  if (counts.costUsd !== undefined) return formatUsd(counts.costUsd);
  return callsWithoutCostOf(counts) > 0 ? copy.costNotReported : null;
}

/** How a model entry is named in the lists: the id, or a label for the gaps. */
export function modelLabel(copy: UsageCopy, model: string): string {
  if (model === "") return copy.unknownModel;
  return model === "other" ? copy.otherModels : model;
}
