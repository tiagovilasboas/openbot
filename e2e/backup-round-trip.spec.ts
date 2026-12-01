import {
  appPage,
  expect,
  stubBotsStore,
  stubConversationsStore,
  seedStoredModel,
  stubKeysStore,
  stubSettingsStore,
  stubMemoryStore,
  stubUsageStore,
  test,
} from "./app-fixture.ts";

test("an exported backup imports into a fresh browser profile", async ({
  page,
  browser,
  model,
}, testInfo) => {
  model.queue({ text: "Reply worth keeping" });
  await page.goto("/");
  const app = appPage(page);

  await page.getByRole("button", { name: "Criar bot" }).click();
  await page.getByRole("textbox", { name: "Nome" }).fill("Ops Bot");
  await page.getByRole("textbox", { name: "Especialidade" }).fill("On call");
  await page
    .getByRole("textbox", { name: "Instruções do bot" })
    .fill("Be brief.");
  await page.getByRole("button", { name: "Salvar bot" }).click();
  await page.getByRole("button", { name: "Chief of Staff Manager" }).click();
  await app.send("Remember this question");
  await expect(page.getByText("Reply worth keeping")).toBeVisible();

  await app.openSettingsTab("Segurança");
  // Backup lives in the collapsed Advanced group of the Security tab.
  await page
    .getByRole("group")
    .filter({ hasText: "Backup" })
    .getByText("Avançado", { exact: true })
    .click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exportar backup" }).click(),
  ]);
  const file = testInfo.outputPath("openbot-backup.json");
  await download.saveAs(file);

  // A different context has fresh storage: nothing of the first one leaks in.
  const fresh = await browser.newContext({ serviceWorkers: "block" });
  // A context made here skips the fixture: give it its own empty stores, so
  // the backup alone fills it and the real server stores stay untouched.
  await seedStoredModel(fresh);
  await stubBotsStore(fresh);
  await stubKeysStore(fresh);
  await stubConversationsStore(fresh);
  await stubSettingsStore(fresh);
  await stubMemoryStore(fresh);
  await stubUsageStore(fresh);
  const freshPage = await fresh.newPage();
  await freshPage.goto("/");
  const freshApp = appPage(freshPage);
  // A fresh install has no agents: the setup itself offers the restore.
  await expect(freshApp.botRows()).toHaveCount(0);
  await freshPage
    .getByText("Já usa o Open Bot? Restaurar um backup", { exact: true })
    .click();
  await freshPage
    .getByLabel("Arquivo de backup do OpenBot")
    .setInputFiles(file);
  await expect(
    freshPage.getByText(/10 bot\(s\) e 1 conversa\(s\)/),
  ).toBeVisible();
  await freshPage.getByRole("radio", { name: /Substituir/ }).check();
  await freshPage.getByRole("button", { name: "Substituir tudo" }).click();

  // The page reloads itself after restoring.
  await expect(freshApp.botRows()).toHaveCount(10);
  await expect(freshApp.botRows().last()).toContainText("Ops Bot");
  await freshPage
    .getByRole("button", { name: "Chief of Staff Manager" })
    .click();
  await expect(freshPage.getByText("Remember this question")).toBeVisible();
  await expect(freshPage.getByText("Reply worth keeping")).toBeVisible();
  await fresh.close();
});

test("a passphrase-protected backup restores only with the passphrase", async ({
  page,
  browser,
  model,
}, testInfo) => {
  model.queue({ text: "Secret reply" });
  await page.goto("/");
  const app = appPage(page);
  await page.getByRole("button", { name: "Chief of Staff Manager" }).click();
  await app.send("Protected question");
  await expect(page.getByText("Secret reply")).toBeVisible();

  await app.openSettingsTab("Segurança");
  await page
    .getByRole("group")
    .filter({ hasText: "Backup" })
    .getByText("Avançado", { exact: true })
    .click();
  const passphraseField = page.getByLabel("Proteger com senha (opcional)");
  await passphraseField.fill("short");
  await page.getByRole("button", { name: "Exportar backup" }).click();
  await expect(page.getByText(/pelo menos 8 caracteres/)).toBeVisible();

  await passphraseField.fill("correct horse battery");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exportar backup" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    /^openbot-backup-\d{4}-\d{2}-\d{2}\.openbot\.json$/,
  );
  const file = testInfo.outputPath("protected.openbot.json");
  await download.saveAs(file);
  await expect(passphraseField).toHaveValue("");

  const fresh = await browser.newContext({ serviceWorkers: "block" });
  await seedStoredModel(fresh);
  await stubBotsStore(fresh);
  await stubKeysStore(fresh);
  await stubConversationsStore(fresh);
  await stubSettingsStore(fresh);
  await stubMemoryStore(fresh);
  await stubUsageStore(fresh);
  const freshPage = await fresh.newPage();
  await freshPage.goto("/");
  await freshPage
    .getByText("Já usa o Open Bot? Restaurar um backup", { exact: true })
    .click();
  await freshPage
    .getByLabel("Arquivo de backup do OpenBot")
    .setInputFiles(file);
  await expect(
    freshPage.getByText("Este backup está protegido por senha."),
  ).toBeVisible();

  const unlock = freshPage.getByLabel("Senha do backup");
  await unlock.fill("wrong passphrase");
  await freshPage.getByRole("button", { name: "Desbloquear" }).click();
  await expect(
    freshPage.getByRole("alert").filter({ hasText: "Senha incorreta" }),
  ).toContainText("Senha incorreta ou arquivo alterado");
  await expect(unlock).toHaveValue("");

  await unlock.fill("correct horse battery");
  await freshPage.getByRole("button", { name: "Desbloquear" }).click();
  await expect(freshPage.getByText(/bot\(s\) e 1 conversa\(s\)/)).toBeVisible();
  await freshPage.getByRole("radio", { name: /Substituir/ }).check();
  await freshPage.getByRole("button", { name: "Substituir tudo" }).click();
  await freshPage
    .getByRole("button", { name: "Chief of Staff Manager" })
    .click();
  await expect(freshPage.getByText("Protected question")).toBeVisible();
  await expect(freshPage.getByText("Secret reply")).toBeVisible();
  await fresh.close();
});
