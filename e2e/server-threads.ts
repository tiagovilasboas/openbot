import type { APIRequestContext } from "@playwright/test";
import { CLIENT_HEADERS } from "./stub-model.ts";

/** Deletes every thread on the real conversations store, so a spec that
 * saved one leaves nothing for the next. */
export async function deleteServerThreads(request: APIRequestContext) {
  const list = await request.get("/api/conversations", {
    headers: CLIENT_HEADERS,
  });
  const { threads } = (await list.json()) as { threads: { botId: string }[] };
  for (const { botId } of threads) {
    await request.delete(
      `/api/conversations?botId=${encodeURIComponent(botId)}`,
      { headers: CLIENT_HEADERS },
    );
  }
}
