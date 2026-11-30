"use client";

import { BotAvatar } from "../bots/BotAvatar.tsx";
import type { BotProfile } from "../bots/bot-types.ts";
import type { UsagePeriod } from "./usage-aggregate.ts";
import type { UsageCopy } from "./usage-copy.ts";
import type { ModelUsage, UsageTotals } from "./usage-counts.ts";
import { UsageCostGap, UsageTokens } from "./UsageCost.tsx";
import { UsageModelList } from "./UsageModelList.tsx";
import { UsageResetControl } from "./UsageResetControl.tsx";

interface UsageBotRowProps {
  bot: BotProfile;
  copy: UsageCopy;
  format: (value: number) => string;
  period: UsagePeriod;
  total: UsageTotals;
  /** What the bot used in `period`. */
  inPeriod: UsageTotals;
  /** The bot's models in `period`. */
  models: readonly ModelUsage[];
  onReset: () => void;
}

/** One bot: what it used in total and in the chosen period, with its own reset. */
export function UsageBotRow({
  bot,
  copy,
  format,
  period,
  total,
  inPeriod,
  models,
  onReset,
}: UsageBotRowProps) {
  return (
    <li className="flex flex-col gap-1 rounded-2xl bg-surface px-3 py-2 md:gap-2 md:p-3.5">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2.5">
          <BotAvatar
            shape={bot.avatarShape}
            color={bot.avatarColor}
            size={28}
          />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-foreground md:text-[15px]">
              {bot.name}
            </span>
            {total.calls === 0 && (
              <span className="block truncate text-xs text-subtle md:text-[13px]">
                {copy.noReplies}
              </span>
            )}
          </span>
        </span>
        <UsageResetControl
          label={copy.reset(bot.name)}
          text={copy.resetShort}
          question={copy.confirmBot}
          confirmLabel={copy.confirmAction}
          cancelLabel={copy.cancel}
          disabled={total.calls === 0}
          onConfirm={onReset}
        />
      </div>
      {total.calls > 0 && (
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
              </dd>
            </>
          )}
        </dl>
      )}
      <UsageCostGap copy={copy} totals={total} />
      {total.calls > 0 && (
        <details className="text-xs md:text-[13px]">
          <summary className="flex min-h-10 cursor-pointer items-center font-medium text-muted hover:text-foreground">
            {copy.modelsToggle}
          </summary>
          <UsageModelList
            copy={copy}
            format={format}
            models={models}
            label={`${copy.byModelTitle}: ${bot.name}`}
          />
        </details>
      )}

      {total.callsWithoutUsage > 0 && (
        <p className="text-xs text-subtle md:text-[13px]">
          {copy.withoutData(total.callsWithoutUsage)}
        </p>
      )}
    </li>
  );
}
