import { InfoHint } from "@/shared/ui/InfoHint.tsx";
import type { UsageCopy } from "./usage-copy.ts";
import { callsWithoutCostOf, type UsageTotals } from "./usage-counts.ts";
import { costText } from "./usage-format.ts";

interface KpiCardProps {
  label: string;
  value: string;
  note?: string | null;
  hint?: string;
  hintLabel?: string;
}

function KpiCard({ label, value, note, hint, hintLabel }: KpiCardProps) {
  return (
    <div className="flex min-w-0 flex-col rounded-2xl border border-border bg-surface px-3 py-2">
      <div className="flex items-center justify-between gap-1">
        <p className="text-xs text-muted">{label}</p>
        {hint && hintLabel && (
          <InfoHint label={hintLabel} align="end">
            {hint}
          </InfoHint>
        )}
      </div>
      <p className="text-lg font-semibold tabular-nums text-foreground">
        {value}
      </p>
      <p className="min-h-4 text-xs text-subtle">{note ?? ""}</p>
    </div>
  );
}

/** Cost, tokens in and out, and replies of the chosen period in one row. */
export function UsageKpiStrip({
  copy,
  format,
  totals,
}: {
  copy: UsageCopy;
  format: (value: number) => string;
  totals: UsageTotals;
}) {
  const missing = callsWithoutCostOf(totals);
  return (
    <div
      role="group"
      aria-label={copy.kpiGroup}
      className="grid grid-cols-2 gap-2 md:grid-cols-4"
    >
      <KpiCard
        label={copy.costLabel}
        value={costText(copy, totals) ?? "–"}
        note={
          totals.costUsd !== undefined && missing > 0
            ? copy.costMissing(missing)
            : null
        }
        hint={copy.costNote}
        hintLabel={copy.moreInfo}
      />
      <KpiCard label={copy.inHeader} value={format(totals.inputTokens)} />
      <KpiCard label={copy.outHeader} value={format(totals.outputTokens)} />
      <KpiCard
        label={copy.repliesLabel}
        value={format(totals.calls)}
        note={
          totals.callsWithoutUsage > 0
            ? copy.withoutData(totals.callsWithoutUsage)
            : null
        }
      />
    </div>
  );
}
