import { appPage, expect, test } from "./app-fixture.ts";
import { CLIENT_HEADERS } from "./stub-model.ts";

// Talks to the real /api/conversations routes (temporary data dir).
test.use({ realConversationsStore: true });

const INDEX_PATH = "/api/conversations/threads";
const isIndexPut = (r: { url(): string; request(): { method(): string } }) =>
  new URL(r.url()).pathname === INDEX_PATH && r.request().method() === "PUT";

// The server store is shared with the other real-store specs, which run in
// parallel: remove only the thread this spec created, never the whole bot.
let touched: { botId: string; threadId: string } | null = null;
test.afterEach(async ({ request }) => {
  if (!touched) return;
  const url = `${INDEX_PATH}?botId=${encodeURIComponent(touched.botId)}`;
  await request.put(url, {
    headers: CLIENT_HEADERS,
    data: { threads: [], deleted: [touched.threadId] },
  });
  touched = null;
});

test("offline: a banner shows, sending is off, a pin waits and reaches the server on reconnect", async ({
  page,
  context,
  request,
}) => {
  await page.goto("/");
  const app = appPage(page);
  await page.getByRole("button", { name: "Conversa paralela" }).click();
  await expect(app.composer).toBeEnabled();

  await context.setOffline(true);
  const banner = page.getByTestId("offline-banner");
  await expect(banner).toContainText("Você está offline");
  await expect(banner).toHaveAttribute("aria-live", "polite");
  await expect(app.composer).toBeDisabled();
  await expect(
    page.getByText("Sem conexão: falar com o modelo precisa do servidor"),
  ).toBeVisible();

  // The pin works on the local copy and waits in the queue.
  await page.getByRole("button", { name: "Fixar" }).click();
  await expect(page.getByRole("button", { name: "Desafixar" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  const delivered = page.waitForResponse(
    (r) =>
      isIndexPut(r) &&
      JSON.stringify(r.request().postDataJSON()).includes('"pinned":true'),
  );
  await context.setOffline(false);
  const response = await delivered;
  expect(response.status()).toBe(200);
  const botId = new URL(response.url()).searchParams.get("botId")!;
  const sent = response.request().postDataJSON() as {
    threads: { id: string; pinned?: boolean }[];
  };
  touched = { botId, threadId: sent.threads.find((t) => t.pinned)!.id };

  await expect(banner).not.toContainText("offline");
  await expect(app.composer).toBeEnabled();
  const index = await request.get(
    `${INDEX_PATH}?botId=${encodeURIComponent(botId)}`,
    { headers: CLIENT_HEADERS },
  );
  const { threads } = (await index.json()) as {
    threads: { pinned: boolean }[];
  };
  expect(threads.some((t) => t.pinned)).toBe(true);
});
