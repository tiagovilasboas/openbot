import { DAILY_LIST_DAYS, totalsOf } from "./usage-aggregate.ts";
import type { UsageCopy } from "./usage-copy.ts";
import { lastDays, type UsageDay } from "./usage-day.ts";
import { costText } from "./usage-format.ts";
import type { UsageRecord } from "./usage-record.ts";

const BAR_AREA_REM = 3.5;

/**
 * The last 14 days as one row of bars, oldest first, sized by the tokens used.
 * Each bar has a readable text for screen readers and a hover title.
 */
export function UsageDayChart({
  copy,
  format,
  records,
  today,
}: {
  copy: UsageCopy;
  format: (value: number) => string;
  records: readonly UsageRecord[];
  today: UsageDay;
}) {
  const days = lastDays(today, DAILY_LIST_DAYS)
    .reverse()
    .map((day) => ({ day, ...totalsOf(records.filter((r) => r.day === day)) }));
  const peak = Math.max(1, ...days.map((d) => d.inputTokens + d.outputTokens));
  const shortDay = (day: string) => day.slice(5);

  return (
    <section className="flex flex-col gap-1 rounded-2xl bg-surface px-3 py-2">
      <h2 className="flex items-baseline gap-2 text-sm font-semibold text-foreground">
        {copy.byDayTitle}
        <span className="text-xs font-normal text-subtle">
          {copy.byDayCaption}
        </span>
      </h2>
      <ul
        aria-label={copy.byDayTitle}
        className="flex items-end gap-1"
        style={{ height: `${BAR_AREA_REM}rem` }}
      >
        {days.map((entry) => {
          const tokens = entry.inputTokens + entry.outputTokens;
          const summary =
            entry.calls === 0
              ? copy.noRepliesInPeriod
              : `${format(entry.inputTokens)} ${copy.input} · ${format(entry.outputTokens)} ${copy.output} · ${costText(copy, entry) ?? "–"}`;
          const text = copy.dayEntry(entry.day, summary);
          return (
            <li
              key={entry.day}
              title={text}
              className="flex h-full min-w-0 flex-1 items-end"
            >
              <span className="sr-only">{text}</span>
              <span
                aria-hidden="true"
                className={`w-full rounded-t-sm ${tokens > 0 ? "bg-accent" : "bg-border"}`}
                style={{
                  height: `${tokens > 0 ? Math.max(6, (tokens / peak) * 100) : 4}%`,
                }}
              />
            </li>
          );
        })}
      </ul>
      <div
        aria-hidden="true"
        className="flex justify-between text-[11px] tabular-nums text-subtle"
      >
        <span>{shortDay(days[0]?.day ?? "")}</span>
        <span>{shortDay(days[days.length - 1]?.day ?? "")}</span>
      </div>
    </section>
  );
}
