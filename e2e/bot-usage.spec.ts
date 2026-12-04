import { appPage, expect, test } from "./app-fixture.ts";

test("usage is summed from what the provider reported, kept on reload, and can be reset", async ({
  page,
  model,
}) => {
  model.queue(
    { text: "Answer one", usage: { inputTokens: 1200, outputTokens: 300 } },
    { text: "Answer two", usage: { inputTokens: 800, outputTokens: 200 } },
    // The provider reported nothing: counted apart, never guessed.
    { text: "Answer three" },
  );
  await page.goto("/");
  const app = appPage(page);

  for (const [question, answer] of [
    ["first", "Answer one"],
    ["second", "Answer two"],
    ["third", "Answer three"],
  ]) {
    await app.send(question);
    await expect(page.getByText(answer)).toBeVisible();
  }

  const dashboard = await app.openUsage();
  const totals = dashboard.getByRole("group", { name: "Totais do período" });

  // The default window is the last 7 days, which holds today's replies.
  await expect(
    dashboard.getByRole("combobox", { name: "Período" }),
  ).toHaveValue("week");
  await expect(totals).toContainText("2.000");
  await expect(totals).toContainText("500");
  await expect(totals).toContainText("1 resposta sem dados de uso");
  const chiefRow = dashboard.getByRole("row", { name: /Chief of Staff/ });
  await expect(chiefRow).toContainText("2.000");
  await expect(chiefRow).toContainText("500");

  // The same replies by the model that answered. The stub reports no cost,
  // so it says so instead of showing $0.
  await dashboard
    .getByRole("combobox", { name: "Ver por" })
    .selectOption("model");
  const modelRow = dashboard.getByRole("row", { name: /e2e\/stub-model/ });
  await expect(modelRow).toContainText("2.000");
  await expect(modelRow).toContainText("custo não informado");
  await expect(dashboard.getByRole("table")).not.toContainText("$0");
  // The 14-day bars carry their numbers as text.
  await expect(
    dashboard.getByRole("list", { name: "Últimos 14 dias" }),
  ).toContainText("2.000 entrada · 500 saída");

  // The numbers live on the device: a reload keeps them.
  await page.reload();
  const again = await app.openUsage();
  await expect(
    again.getByRole("row", { name: /Chief of Staff/ }),
  ).toContainText("2.000");

  // Reset asks first; cancelling keeps everything.
  await again.getByRole("button", { name: "Zerar uso", exact: true }).click();
  await again
    .getByRole("combobox", { name: "O que zerar" })
    .selectOption({ label: "Chief of Staff" });
  await again
    .getByRole("button", { name: "Zerar uso de Chief of Staff" })
    .click();
  await expect(again.getByRole("alert")).toContainText(
    "Zerar o uso deste bot?",
  );
  await again.getByRole("button", { name: "Cancelar" }).click();
  await expect(
    again.getByRole("row", { name: /Chief of Staff/ }),
  ).toContainText("2.000");

  await again
    .getByRole("button", { name: "Zerar uso de Chief of Staff" })
    .click();
  await again.getByRole("button", { name: "Sim, zerar" }).click();
  await expect(again).toContainText("Nenhuma resposta contada ainda.");
  await expect(
    again.getByRole("button", { name: "Zerar uso", exact: true }),
  ).toBeDisabled();
});

test("reset all clears every bot after one confirmation", async ({
  page,
  model,
}) => {
  model.queue({
    text: "Only answer",
    usage: { inputTokens: 10, outputTokens: 4 },
  });
  await page.goto("/");
  const app = appPage(page);
  await app.send("hello");
  await expect(page.getByText("Only answer")).toBeVisible();

  const dashboard = await app.openUsage();
  await expect(
    dashboard.getByRole("group", { name: "Totais do período" }),
  ).toContainText("10");

  await dashboard
    .getByRole("button", { name: "Zerar uso", exact: true })
    .click();
  await dashboard.getByRole("button", { name: "Zerar tudo" }).click();
  await expect(dashboard.getByRole("alert")).toContainText(
    "Zerar o uso de todos os bots?",
  );
  await dashboard.getByRole("button", { name: "Sim, zerar" }).click();
  await expect(dashboard).toContainText("Nenhuma resposta contada ainda.");
});

test("the usage dashboard opens from the menu and returns to the chat", async ({
  page,
}) => {
  await page.goto("/");
  const app = appPage(page);
  const dashboard = await app.openUsage();
  // The chat is out of the way, not gone: back brings it back as it was.
  await expect(app.composer).toBeHidden();
  await dashboard.getByRole("button", { name: "Voltar ao chat" }).click();
  await expect(dashboard).toBeHidden();
  await expect(app.composer).toBeVisible();
});
