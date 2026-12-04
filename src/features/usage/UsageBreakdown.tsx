"use client";

import { Fragment, useId } from "react";
import { splitIdleRows, type BreakdownRow } from "./usage-breakdown.ts";
import type { UsageCopy, UsageView } from "./usage-copy.ts";
import { callsWithoutCostOf, type UsageTotals } from "./usage-counts.ts";
import { costText } from "./usage-format.ts";

const VIEWS: readonly UsageView[] = ["bot", "model", "origin"];
/** More lines than this scroll inside the card instead of growing the page. */
const SCROLL_ABOVE_ROWS = 8;

/**
 * One table for what used the tokens, switched by a single "View by" select
 * (bot, model or where it ran) instead of three stacked lists.
 */
export function UsageBreakdown({
  copy,
  format,
  view,
  onViewChange,
  rows,
}: {
  copy: UsageCopy;
  format: (value: number) => string;
  view: UsageView;
  onViewChange: (view: UsageView) => void;
  rows: readonly BreakdownRow[];
}) {
  const selectId = useId();
  const { active: visible, idleLabels } = splitIdleRows(rows);
  // Bots with no replies share one line instead of a row each of zeros.
  const idleBots = view === "bot" ? idleLabels : [];
  // A bot's model rows are lines of the table too.
  const lines = visible.reduce(
    (sum, row) => sum + 1 + (row.children?.length ?? 0),
    0,
  );
  const scrolls = lines > SCROLL_ABOVE_ROWS;

  return (
    <section
      aria-label={copy.breakdownTitle}
      className="flex min-h-0 flex-col gap-2 rounded-2xl bg-surface px-3 py-2"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">
          {copy.breakdownTitle}
        </h2>
        <div className="flex items-center gap-2">
          <label htmlFor={selectId} className="text-xs text-muted">
            {copy.viewBy}
          </label>
          <select
            id={selectId}
            value={view}
            onChange={(event) => onViewChange(event.target.value as UsageView)}
            className="min-h-10 rounded-xl border border-border bg-background px-2 text-sm text-foreground"
          >
            {VIEWS.map((option) => (
              <option key={option} value={option}>
                {copy.viewLabel[option]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="py-2 text-xs text-subtle">{copy.noRepliesInPeriod}</p>
      ) : (
        <div
          {...(scrolls
            ? {
                role: "region",
                "aria-label": `${copy.breakdownTitle}: ${copy.viewLabel[view]}`,
                tabIndex: 0,
              }
            : {})}
          className={`min-h-0 rounded-lg ${scrolls ? "max-h-72 overflow-y-auto" : ""}`}
        >
          <table className="w-full border-collapse text-left text-xs tabular-nums md:text-[13px]">
            <caption className="sr-only">
              {copy.breakdownTitle}: {copy.viewLabel[view]}
            </caption>
            <thead className="sticky top-0 bg-surface text-muted">
              <tr>
                <th scope="col" className="py-1 pr-2 font-medium">
                  {copy.viewColumn[view]}
                </th>
                <th scope="col" className="px-1 py-1 text-right font-medium">
                  {copy.inHeader}
                </th>
                <th scope="col" className="px-1 py-1 text-right font-medium">
                  {copy.outHeader}
                </th>
                <th scope="col" className="px-1 py-1 text-right font-medium">
                  {copy.repliesLabel}
                </th>
                <th scope="col" className="py-1 pl-1 text-right font-medium">
                  {copy.costHeader}
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <Fragment key={row.key}>
                  <tr className="border-t border-border">
                    <th
                      scope="row"
                      className="max-w-[8rem] truncate py-1.5 pr-2 font-medium text-foreground sm:max-w-none"
                      title={row.label}
                    >
                      {row.label}
                      {row.soleModel !== undefined ? (
                        <span className="block truncate text-[11px] font-normal text-muted">
                          {row.soleModel}
                        </span>
                      ) : null}
                    </th>
                    <CountCells
                      copy={copy}
                      format={format}
                      counts={row.counts}
                    />
                  </tr>
                  {row.children?.map((child) => (
                    <tr key={child.key}>
                      <th
                        scope="row"
                        className="max-w-[8rem] truncate py-0.5 pl-4 pr-2 font-normal text-muted sm:max-w-none"
                        title={child.label}
                      >
                        <span className="sr-only">
                          {copy.modelRowPrefix(row.label)}
                        </span>
                        {child.label}
                      </th>
                      <CountCells
                        copy={copy}
                        format={format}
                        counts={child.counts}
                      />
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {visible.length > 0 && idleBots.length > 0 && (
        <p className="text-xs text-subtle">
          <span className="font-medium text-muted">{copy.idleBots}</span>{" "}
          {idleBots.join(", ")}
        </p>
      )}
    </section>
  );
}

/** The four number cells of a line: input, output, replies and cost. */
function CountCells({
  copy,
  format,
  counts,
}: {
  copy: UsageCopy;
  format: (value: number) => string;
  counts: UsageTotals;
}) {
  const gap = callsWithoutCostOf(counts);
  return (
    <>
      <td className="px-1 py-1.5 text-right text-foreground">
        {format(counts.inputTokens)}
      </td>
      <td className="px-1 py-1.5 text-right text-foreground">
        {format(counts.outputTokens)}
      </td>
      <td className="px-1 py-1.5 text-right text-foreground">
        {format(counts.calls)}
      </td>
      <td
        className="py-1.5 pl-1 text-right text-foreground"
        title={
          counts.costUsd !== undefined && gap > 0
            ? copy.costMissing(gap)
            : undefined
        }
      >
        {costText(copy, counts) ?? "–"}
      </td>
    </>
  );
}
