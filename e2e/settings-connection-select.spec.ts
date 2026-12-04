import { appPage, expect, test } from "./app-fixture.ts";

test("the router connection is one dropdown and Settings lists no models", async ({
  page,
}) => {
  await page.goto("/");
  await appPage(page).openSettingsTab("Modelo");

  // No stacked preset rows and no free-model list in Settings.
  await expect(page.getByRole("radio", { name: /9Router/ })).toHaveCount(0);
  await expect(
    page.getByRole("radiogroup", { name: "Modelos gratuitos" }),
  ).toHaveCount(0);

  const select = page.getByRole("button", { name: /Presets Rápidos/ });
  await expect(select).toContainText("OpenRouter");
  await expect(select).toContainText("Grátis");

  // Keyboard: open, move to the next option, choose it.
  await select.focus();
  await page.keyboard.press("Enter");
  const listbox = page.getByRole("listbox");
  await expect(listbox).toBeVisible();
  await expect(listbox.getByRole("option")).toHaveCount(2);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(listbox).toBeHidden();
  await expect(select).toContainText("9Router / OmniRoute");
  await expect(select).toContainText("Local");

  // Escape closes without changing the choice.
  await select.click();
  await page.keyboard.press("Escape");
  await expect(listbox).toBeHidden();
  await expect(select).toContainText("9Router / OmniRoute");

  // Mouse: back to OpenRouter.
  await select.click();
  await page.getByRole("option", { name: /OpenRouter/ }).click();
  await expect(select).toContainText("OpenRouter");
});

test("language and theme share one row, and the info hints are reachable", async ({
  page,
}) => {
  await page.goto("/");
  await appPage(page).openSettingsTab("Modelo");

  const language = page.getByRole("button", { name: /Idioma$/ });
  await expect(language).toContainText("Português");
  await language.click();
  await page.getByRole("option", { name: "English" }).click();
  await expect(page.getByRole("button", { name: /Language$/ })).toContainText(
    "English",
  );

  // The routine toggle is one line; its description is behind the info icon.
  await page
    .getByRole("button", { name: "About routine notifications" })
    .click();
  await expect(page.getByRole("note")).toContainText("system notification");

  // Put the language back for the other specs sharing the server.
  await page.getByRole("button", { name: /Language$/ }).click();
  await page.getByRole("option", { name: "Português" }).click();
});
