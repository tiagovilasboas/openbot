import { appPage, expect, test } from "./app-fixture.ts";

const bodyBackground = () => getComputedStyle(document.body).backgroundColor;

test("picking a theme in Settings applies it and survives a reload", async ({
  page,
}) => {
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  const darkBackground = await page.evaluate(bodyBackground);

  await appPage(page).openSettingsTab("Modelo");
  await page.getByRole("button", { name: /Tema$/ }).click();
  await page.getByRole("option", { name: "Claro" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(html).not.toHaveClass(/dark/);
  expect(await page.evaluate(bodyBackground)).not.toBe(darkBackground);

  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");

  await appPage(page).openSettingsTab("Modelo");
  await page.getByRole("button", { name: /Tema$/ }).click();
  await page.getByRole("option", { name: "Preto puro" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(html).toHaveClass(/dark/);
  // The default leaves no inline override behind: the stylesheet rules.
  expect((await html.getAttribute("style")) ?? "").not.toContain(
    "--background",
  );
  expect(await page.evaluate(bodyBackground)).toBe(darkBackground);
});

test("the themes route answers with a list and the folder", async ({
  request,
}) => {
  const response = await request.get("/api/themes", {
    headers: { "x-openbot-client": "1" },
  });
  expect(response.ok()).toBe(true);
  const body = await response.json();
  expect(Array.isArray(body.themes)).toBe(true);
  expect(typeof body.directory).toBe("string");
});
