"use client";

import { useCallback, useEffect, useState } from "react";
import type { UsagePeriod } from "./usage-aggregate.ts";
import type { ServerUsageRow } from "./server-usage-merge.ts";
import {
  clearServerUsageRows,
  fetchServerUsage,
} from "./sync/server-usage-api.ts";

/**
 * The server's own usage rows. They load when the screen opens and load again
 * when `period` changes and when the window regains focus or becomes visible
 * (no polling). `clear` forgets one bot's rows (or all) on the server and
 * here, together with the reset.
 */
export function useServerUsage(period: UsagePeriod) {
  const [rows, setRows] = useState<ServerUsageRow[]>([]);

  useEffect(() => {
    let live = true;
    const refresh = () => {
      void fetchServerUsage().then((loaded) => {
        if (live) setRows(loaded);
      });
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      live = false;
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [period]);

  const clear = useCallback((botId?: string) => {
    setRows((current) =>
      botId === undefined ? [] : current.filter((r) => r.botId !== botId),
    );
    void clearServerUsageRows(botId);
  }, []);

  return { rows, clear };
}
