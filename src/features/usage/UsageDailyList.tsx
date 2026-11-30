import type { DayUsage } from "./usage-aggregate.ts";
import type { UsageCopy } from "./usage-copy.ts";
import { costText } from "./usage-format.ts";

/** Plain table of the recent days: tokens in and out, and the reported USD. */
export function UsageDailyList({
  copy,
  format,
  days,
}: {
  copy: UsageCopy;
  format: (value: number) => string;
  days: readonly DayUsage[];
}) {
  if (days.length === 0) return null;
  return (
    <div className="overflow-x-auto rounded-2xl bg-surface px-3 py-2 md:p-3.5">
      <table className="w-full border-collapse text-left text-xs tabular-nums md:text-[13px]">
        <caption className="pb-1.5 text-left text-sm font-semibold text-foreground md:text-[15px]">
          {copy.byDayTitle}
          <span className="block text-xs font-normal text-subtle md:text-[13px]">
            {copy.byDayCaption}
          </span>
        </caption>
        <thead>
          <tr className="text-muted">
            <th scope="col" className="py-1 pr-2 font-medium">
              {copy.dayHeader}
            </th>
            <th scope="col" className="py-1 pr-2 font-medium">
              {copy.tokensHeader}
            </th>
            <th scope="col" className="py-1 text-right font-medium">
              {copy.costHeader}
            </th>
          </tr>
        </thead>
        <tbody>
          {days.map((entry) => (
            <tr key={entry.day} className="border-t border-border">
              <th scope="row" className="py-1.5 pr-2 font-medium">
                {entry.day}
              </th>
              <td className="py-1.5 pr-2 text-foreground">
                {format(entry.inputTokens)} · {format(entry.outputTokens)}
              </td>
              <td className="py-1.5 text-right text-foreground">
                {costText(copy, entry) ?? "–"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
