"use client";

import type { UsagePeriod } from "./usage-aggregate.ts";
import { USAGE_PERIODS } from "./usage-aggregate.ts";
import type { UsageCopy } from "./usage-copy.ts";

/** Picks the window the summary, the rows and the model list show. */
export function UsagePeriodSwitch({
  copy,
  period,
  onChange,
}: {
  copy: UsageCopy;
  period: UsagePeriod;
  onChange: (period: UsagePeriod) => void;
}) {
  return (
    <div
      role="group"
      aria-label={copy.periodGroup}
      className="grid grid-cols-4 gap-1 rounded-2xl bg-surface p-1"
    >
      {USAGE_PERIODS.map((option) => {
        const selected = option === period;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={selected}
            aria-label={copy.periodLabel[option]}
            onClick={() => onChange(option)}
            className={`min-h-10 rounded-xl px-1 text-xs font-medium transition-colors active:scale-[0.97] md:text-[13px] ${
              selected
                ? "bg-foreground font-semibold text-background"
                : "text-muted hover:text-foreground"
            }`}
          >
            {copy.periodShort[option]}
          </button>
        );
      })}
    </div>
  );
}
