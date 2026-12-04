"use client";

import { useEffect, useId, useRef } from "react";
import { InfoHint } from "@/shared/ui/InfoHint.tsx";
import type { ChatLanguage } from "../chat/respond-to-message.ts";
import { USAGE_PERIODS, type UsagePeriod } from "./usage-aggregate.ts";
import { UsageBreakdown } from "./UsageBreakdown.tsx";
import { UsageDayChart } from "./UsageDayChart.tsx";
import { UsageKpiStrip } from "./UsageKpiStrip.tsx";
import { UsageResetMenu } from "./UsageResetMenu.tsx";
import { useUsageDashboard } from "./use-usage-dashboard.ts";

/**
 * Usage as a screen of its own, opened from the sidebar: the totals of a
 * period, the last 14 days and one table of what used them. Tokens and cost
 * are what the providers reported, kept on this device; nothing is estimated.
 */
export function UsageDashboard({
  language,
  onClose,
}: {
  language: ChatLanguage;
  onClose: () => void;
}) {
  const usage = useUsageDashboard(language);
  const { copy } = usage;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const periodId = useId();

  useEffect(() => {
    titleRef.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // A dialog above the dashboard (Settings) takes the Escape first.
      if (event.key !== "Escape" || document.querySelector('[role="dialog"]'))
        return;
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const empty = usage.records.length === 0;

  return (
    <main
      data-usage-dashboard
      aria-labelledby="usage-title"
      className="flex h-full min-w-0 flex-1 flex-col overflow-y-auto bg-background"
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-3 pb-4 pt-[max(0.75rem,var(--safe-top))] md:px-6 md:py-5">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <button
            type="button"
            aria-label={copy.back}
            onClick={onClose}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-foreground active:scale-[0.97]"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-5"
              aria-hidden="true"
            >
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <div className="min-w-0 flex-1">
            <h1
              id="usage-title"
              ref={titleRef}
              tabIndex={-1}
              className="text-lg font-semibold outline-none"
            >
              {copy.title}
            </h1>
            <p className="flex items-center gap-1 text-xs text-subtle">
              <span>{copy.summary}</span>
              <InfoHint label={copy.moreInfo}>{copy.deviceNote}</InfoHint>
            </p>
          </div>
          <div className="flex w-full items-center justify-between gap-2 md:w-auto">
            <label htmlFor={periodId} className="sr-only">
              {copy.periodGroup}
            </label>
            <select
              id={periodId}
              value={usage.period}
              onChange={(event) =>
                usage.setPeriod(event.target.value as UsagePeriod)
              }
              className="min-h-10 rounded-xl border border-border bg-surface px-2 text-sm text-foreground"
            >
              {USAGE_PERIODS.map((option) => (
                <option key={option} value={option}>
                  {copy.periodLabel[option]}
                </option>
              ))}
            </select>
            <UsageResetMenu
              copy={copy}
              bots={usage.bots}
              disabled={empty}
              onResetBot={usage.resetBot}
              onResetAll={usage.resetAll}
            />
          </div>
        </header>

        {empty ? (
          <p className="rounded-2xl bg-surface px-3 py-3 text-sm text-muted">
            {usage.bots.length === 0 ? copy.noBots : copy.emptyDashboard}
          </p>
        ) : (
          <>
            <UsageKpiStrip
              copy={copy}
              format={usage.format}
              totals={usage.totals}
            />
            <UsageDayChart
              copy={copy}
              format={usage.format}
              records={usage.records}
              today={usage.today}
            />
            <UsageBreakdown
              copy={copy}
              format={usage.format}
              view={usage.view}
              onViewChange={usage.setView}
              rows={usage.rows}
            />
          </>
        )}
      </div>
    </main>
  );
}
