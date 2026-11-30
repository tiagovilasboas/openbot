import { appPage, expect, test } from "./app-fixture.ts";
import { CLIENT_HEADERS } from "./stub-model.ts";

// Talks to the real /api/conversations route (temporary data dir).
test.use({ realConversationsStore: true });

// The server store is shared with the other real-store specs: leave no thread.
test.afterEach(async ({ request }) => {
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
});

test("clearing this device wipes the local copy and reloads from the server", async ({
  page,
  model,
}) => {
  model.queue({ text: "Reply from the stub" });
  await page.goto("/");
  const app = appPage(page);
  const saved = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === "/api/conversations" &&
      r.request().method() === "PUT" &&
      JSON.stringify(r.request().postDataJSON()).includes("Reply from"),
  );
  await app.send("Keep me on the server");
  await saved;

  await page.evaluate(() => {
    window.localStorage.setItem("openbot_msgs_probe", "stale");
  });
  await app.openSettingsTab("Segurança");
  await page.getByRole("button", { name: "Limpar este aparelho" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("continuam no servidor");

  await Promise.all([
    page.waitForEvent("load"),
    dialog.getByRole("button", { name: "Limpar e recarregar" }).click(),
  ]);

  const thread = page.getByRole("region", { name: "Conversa" });
  await expect(thread.getByText("Keep me on the server")).toBeVisible();
  expect(
    await page.evaluate(() =>
      window.localStorage.getItem("openbot_msgs_probe"),
    ),
  ).toBeNull();
  expect(model.chatRequests()).toHaveLength(1);
});
