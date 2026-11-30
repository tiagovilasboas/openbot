"use client";

import { useCallback, useEffect, useState } from "react";
import type { ServerUsageRow } from "./server-usage-merge.ts";
import {
  clearServerUsageRows,
  fetchServerUsage,
} from "./sync/server-usage-api.ts";

/**
 * The server's own usage rows, loaded when the screen opens. `clear` forgets
 * one bot's rows (or all) on the server and here, together with the reset.
 */
export function useServerUsage() {
  const [rows, setRows] = useState<ServerUsageRow[]>([]);

  useEffect(() => {
    let live = true;
    void fetchServerUsage().then((loaded) => {
      if (live) setRows(loaded);
    });
    return () => {
      live = false;
    };
  }, []);

  const clear = useCallback((botId?: string) => {
    setRows((current) =>
      botId === undefined ? [] : current.filter((r) => r.botId !== botId),
    );
    void clearServerUsageRows(botId);
  }, []);

  return { rows, clear };
}
