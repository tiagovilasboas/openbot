"use client";

import { FORMAT_LOCALE } from "../language/language.ts";
import { useMemo, useState, useSyncExternalStore } from "react";
import { loadBotsFromStorage, subscribeBots } from "../bots/bot-storage.ts";
import type { BotProfile } from "../bots/bot-types.ts";
import type { ChatLanguage } from "../chat/respond-to-message.ts";
import { getUsageCopy } from "./usage-copy.ts";
import {
  dailyBreakdown,
  modelBreakdown,
  recordsInPeriod,
  totalsOf,
  type UsagePeriod,
} from "./usage-aggregate.ts";
import { localDay } from "./usage-day.ts";
import { clearAllUsage, clearBotUsage } from "./usage-storage.ts";
import { UsageBotRow } from "./UsageBotRow.tsx";
import { UsageDailyList } from "./UsageDailyList.tsx";
import { UsageOriginList } from "./UsageOriginList.tsx";
import { originBreakdown } from "./usage-origin.ts";
import { UsageModelList } from "./UsageModelList.tsx";
import { UsagePeriodSwitch } from "./UsagePeriodSwitch.tsx";
import { UsageResetControl } from "./UsageResetControl.tsx";
import { UsageSummaryCard } from "./UsageSummaryCard.tsx";
import { mergeServerUsage } from "./server-usage-merge.ts";
import { useServerUsage } from "./use-server-usage.ts";
import { useUsage } from "./use-usage.ts";

const NO_BOTS: BotProfile[] = [];
const getServerBots = () => NO_BOTS;

/**
 * Tokens used per bot, from what the providers reported and kept only on this
 * device. Replies the provider gave no counts for are counted apart and shown
 * as such: nothing here is an estimate.
 */
export function UsageSection({ language }: { language: ChatLanguage }) {
  const copy = getUsageCopy(language);
  const bots = useSyncExternalStore(
    subscribeBots,
    loadBotsFromStorage,
    getServerBots,
  );
  const [period, setPeriod] = useState<UsagePeriod>("week");
  const local = useUsage();
  const server = useServerUsage(period);
  const records = useMemo(
    () => mergeServerUsage(local, server.rows),
    [local, server.rows],
  );
  const format = useMemo(() => {
    const formatter = new Intl.NumberFormat(FORMAT_LOCALE[language]);
    return (value: number) => formatter.format(value);
  }, [language]);
  const today = localDay(new Date());
  const inPeriod = recordsInPeriod(records, period, today);

  return (
    <section
      aria-labelledby="usage-title"
      className="flex flex-col gap-3 md:gap-4"
    >
      <div>
        <h3 id="usage-title" className="text-sm font-semibold md:text-[15px]">
          {copy.title}
        </h3>
        <p className="text-xs text-subtle md:text-[13px]">
          {copy.description} {copy.deviceNote}
        </p>
      </div>

      {records.length > 0 && (
        <>
          <UsagePeriodSwitch copy={copy} period={period} onChange={setPeriod} />
          <UsageSummaryCard
            copy={copy}
            format={format}
            period={period}
            total={totalsOf(records)}
            inPeriod={totalsOf(inPeriod)}
          />
          <div className="flex flex-col gap-1.5 rounded-2xl bg-surface px-3 py-2.5 md:p-3.5">
            <h4 className="text-sm font-semibold text-foreground md:text-[15px]">
              {copy.byModelTitle}
            </h4>
            <p className="text-xs text-subtle md:text-[13px]">
              {copy.byModelHint}
            </p>
            <UsageModelList
              copy={copy}
              format={format}
              models={modelBreakdown(inPeriod)}
              label={copy.byModelTitle}
            />
          </div>
          <div className="flex flex-col gap-1.5 rounded-2xl bg-surface px-3 py-2.5 md:p-3.5">
            <h4 className="text-sm font-semibold text-foreground md:text-[15px]">
              {copy.byOriginTitle}
            </h4>
            <p className="text-xs text-subtle md:text-[13px]">
              {copy.byOriginHint}
            </p>
            <UsageOriginList
              copy={copy}
              format={format}
              origins={originBreakdown(local, server.rows, period, today)}
            />
          </div>
          <UsageDailyList
            copy={copy}
            format={format}
            days={dailyBreakdown(records, today)}
          />
        </>
      )}

      {bots.length === 0 ? (
        <p className="text-xs text-subtle md:text-[13px]">{copy.noBots}</p>
      ) : (
        <ul className="flex flex-col gap-1.5 md:gap-2">
          {bots.map((bot) => (
            <UsageBotRow
              key={bot.id}
              bot={bot}
              copy={copy}
              format={format}
              period={period}
              total={totalsOf(records.filter((r) => r.botId === bot.id))}
              inPeriod={totalsOf(inPeriod.filter((r) => r.botId === bot.id))}
              models={modelBreakdown(
                inPeriod.filter((r) => r.botId === bot.id),
              )}
              onReset={() => {
                clearBotUsage(bot.id);
                server.clear(bot.id);
              }}
            />
          ))}
        </ul>
      )}

      <div className="flex justify-end">
        <UsageResetControl
          label={copy.resetAll}
          question={copy.confirmAll}
          confirmLabel={copy.confirmAction}
          cancelLabel={copy.cancel}
          disabled={records.length === 0}
          onConfirm={() => {
            clearAllUsage();
            server.clear();
          }}
        />
      </div>
    </section>
  );
}
