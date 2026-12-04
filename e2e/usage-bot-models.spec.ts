import { localDay } from "../src/features/usage/usage-day.ts";
import { appPage, expect, test } from "./app-fixture.ts";

/** Chief of Staff used two models; Engineering used one. Stored locally. */
function seededUsage(day: string) {
  return [
    {
      botId: "chief-of-staff",
      day,
      calls: 4,
      callsWithoutUsage: 0,
      inputTokens: 400,
      outputTokens: 40,
      costUsd: 1.75,
      byModel: [
        {
          model: "openai/gpt-4o-mini",
          calls: 1,
          callsWithoutUsage: 0,
          inputTokens: 100,
          outputTokens: 10,
          costUsd: 0.5,
        },
        {
          model: "anthropic/claude-haiku",
          calls: 3,
          callsWithoutUsage: 0,
          inputTokens: 300,
          outputTokens: 30,
          costUsd: 1.25,
        },
      ],
    },
    {
      botId: "engineering",
      day,
      calls: 2,
      callsWithoutUsage: 0,
      inputTokens: 200,
      outputTokens: 20,
      costUsd: 0.2,
      byModel: [
        {
          model: "openai/gpt-4o-mini",
          calls: 2,
          callsWithoutUsage: 0,
          inputTokens: 200,
          outputTokens: 20,
          costUsd: 0.2,
        },
      ],
    },
  ];
}

test("the bot view splits a bot's cost under it by model, and names a single model", async ({
  page,
  context,
}) => {
  const seed = seededUsage(localDay(new Date()));
  await context.addInitScript((records) => {
    if (!localStorage.getItem("openbot_usage")) {
      localStorage.setItem("openbot_usage", JSON.stringify(records));
    }
  }, seed);
  await page.goto("/");
  const dashboard = await appPage(page).openUsage();
  await dashboard
    .getByRole("combobox", { name: "Ver por" })
    .selectOption("bot");

  // The total row first, then one row per model, in the same table.
  const chief = dashboard.getByRole("row", { name: /Chief of Staff/ });
  await expect(chief).toHaveCount(3);
  await expect(chief.first()).toContainText("$1.75");
  const cheap = dashboard.getByRole("row", {
    name: /Chief of Staff, modelo: openai\/gpt-4o-mini/,
  });
  await expect(cheap).toContainText("$0.50");
  const sonnet = dashboard.getByRole("row", {
    name: /Chief of Staff, modelo: anthropic\/claude-haiku/,
  });
  await expect(sonnet).toContainText("$1.25");
  await expect(sonnet).toContainText("3");

  // One model: no sub-rows, the model name is the second line of the bot.
  const engineering = dashboard.getByRole("row", { name: /Engineering/ });
  await expect(engineering).toHaveCount(1);
  await expect(engineering).toContainText("openai/gpt-4o-mini");
  await expect(engineering).not.toContainText("modelo:");

  // Bots with no replies are one line of names, not a row of zeros each.
  await expect(dashboard.getByRole("row", { name: /Finance/ })).toHaveCount(0);
  const idle = dashboard.getByText("Sem uso no período:").locator("..");
  await expect(idle).toContainText("Finance");
  await expect(idle).toContainText("Career");
});
