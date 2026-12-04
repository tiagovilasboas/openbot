import { appPage, expect, test } from "./app-fixture.ts";
import { stubLevels } from "./tool-levels-stub.ts";

test("settings set a level per tool; allow is only offered to tools that opt in", async ({
  page,
  context,
}) => {
  const levels = await stubLevels(context, [
    { name: "memory_add_note", level: "ask", canAllow: true },
    { name: "github_list_open_items", level: "ask", canAllow: false },
  ]);
  await page.goto("/");
  await appPage(page).openSettingsTab("Segurança");

  const section = page.getByRole("region", {
    name: "Nível de cada ferramenta",
  });
  const note = section.getByRole("combobox", {
    name: "Salvar uma nota na memória",
  });
  const github = section.getByRole("combobox", {
    name: "Ler issues e PRs abertos no GitHub",
  });

  // Allow is listed but disabled for the tool that does not opt in.
  await expect(note.getByRole("option")).toHaveCount(3);
  await expect(github.getByRole("option")).toHaveCount(3);
  await expect(github.getByRole("option", { name: "Permitir" })).toBeDisabled();
  await expect(note.getByRole("option", { name: "Permitir" })).toBeEnabled();
  await expect(note).toHaveValue("ask");

  // Mouse and keyboard both set a level.
  await note.selectOption("allow");
  await expect(note).toHaveValue("allow");
  // A second change is ignored until the first save answers.
  await expect(section.locator('[aria-busy="true"]')).toHaveCount(0);
  await note.focus();
  // Typing the first letter of an option picks it, with no pointer.
  await page.keyboard.press("b");
  await expect(note).toHaveValue("block");
  await github.selectOption("block");
  await expect(github).toHaveValue("block");
  expect(levels.puts()).toEqual([
    { toolName: "memory_add_note", level: "allow" },
    { toolName: "memory_add_note", level: "block" },
    { toolName: "github_list_open_items", level: "block" },
  ]);
});

test("a long tool list starts grouped by source and collapsed", async ({
  page,
  context,
}) => {
  const names = [
    "github_list_open_items",
    "github_get_pull_request",
    "read_page",
    "render_page",
    "workspace_list",
    "workspace_read",
    "memory_add_note",
    "create_bot",
    "mcp__fs__read",
  ];
  await stubLevels(
    context,
    names.map((name, index) => ({
      name,
      level: index === 0 ? "block" : "ask",
      canAllow: true,
    })),
  );
  await page.goto("/");
  await appPage(page).openSettingsTab("Segurança");
  const section = page.getByRole("region", {
    name: "Nível de cada ferramenta",
  });
  const github = section.locator("details", { hasText: "GitHub (2)" });
  await expect(github).toContainText("0 permitida(s), 1 bloqueada(s)");
  await expect(github).not.toHaveAttribute("open", "");
  await expect(section.getByRole("combobox")).toHaveCount(0);
  await github.getByText("GitHub (2)").click();
  await expect(section.getByRole("combobox")).toHaveCount(2);
});

test("level selects are 40px touch targets on a phone", async ({
  page,
  context,
}) => {
  await stubLevels(context, [
    { name: "memory_add_note", level: "ask", canAllow: true },
  ]);
  await page.goto("/");
  // The sidebar holds Settings at desktop size; measure once at phone size.
  await appPage(page).openSettingsTab("Segurança");
  await page.setViewportSize({ width: 375, height: 760 });
  const section = page.getByRole("region", {
    name: "Nível de cada ferramenta",
  });
  const box = await section.getByRole("combobox").boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(40);
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(40);
});
