"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { loadBotsFromStorage, subscribeBots } from "../bots/bot-storage.ts";
import type { BotProfile } from "../bots/bot-types.ts";
import { FORMAT_LOCALE } from "../language/language.ts";
import type { ChatLanguage } from "../chat/respond-to-message.ts";
import {
  recordsInPeriod,
  totalsOf,
  type UsagePeriod,
} from "./usage-aggregate.ts";
import { breakdownRows } from "./usage-breakdown.ts";
import { getUsageCopy, type UsageView } from "./usage-copy.ts";
import { localDay } from "./usage-day.ts";
import { clearAllUsage, clearBotUsage } from "./usage-storage.ts";
import { mergeServerUsage } from "./server-usage-merge.ts";
import { useServerUsage } from "./use-server-usage.ts";
import { useUsage } from "./use-usage.ts";

const NO_BOTS: BotProfile[] = [];
const getServerBots = () => NO_BOTS;

/**
 * Everything the Usage dashboard shows: the chosen period and view, the
 * records (this browser's plus the server's), their totals and the table rows.
 */
export function useUsageDashboard(language: ChatLanguage) {
  const copy = getUsageCopy(language);
  const bots = useSyncExternalStore(
    subscribeBots,
    loadBotsFromStorage,
    getServerBots,
  );
  const [period, setPeriod] = useState<UsagePeriod>("week");
  const [view, setView] = useState<UsageView>("bot");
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
  const rows = breakdownRows(view, {
    copy,
    bots,
    records,
    local,
    serverRows: server.rows,
    period,
    today,
  });
  const clearBot = server.clear;
  const resetBot = useCallback(
    (botId: string) => {
      clearBotUsage(botId);
      clearBot(botId);
    },
    [clearBot],
  );
  const resetAll = useCallback(() => {
    clearAllUsage();
    clearBot();
  }, [clearBot]);

  return {
    copy,
    bots,
    period,
    setPeriod,
    view,
    setView,
    records,
    format,
    today,
    totals: totalsOf(inPeriod),
    rows,
    resetBot,
    resetAll,
  };
}
