import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { appPage, expect, test } from "./app-fixture.ts";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const BLOCKING = new Set(["serious", "critical"]);

type Info = { annotations: Array<{ type: string; description?: string }> };

/**
 * Runs axe over the current page. Serious and critical violations fail the
 * test; moderate and minor ones are attached as annotations so they stay
 * visible in the report without blocking.
 */
async function audit(page: Page, name: string, info: Info, scope?: string) {
  let builder = new AxeBuilder({ page }).withTags(TAGS);
  if (scope) builder = builder.include(scope);
  const { violations } = await builder.analyze();
  for (const v of violations.filter((x) => !BLOCKING.has(x.impact ?? ""))) {
    info.annotations.push({
      type: `a11y-${v.impact}`,
      description: `${name}: ${v.id} (${v.nodes.length} nodes) ${v.helpUrl}`,
    });
  }
  const report = violations
    .filter((x) => BLOCKING.has(x.impact ?? ""))
    .map(
      (v) =>
        `${v.id} [${v.impact}] ${v.help}\n` +
        v.nodes
          .slice(0, 6)
          .map(
            (n) =>
              `    ${n.target.join(" ")} :: ${n.failureSummary?.split("\n")[1] ?? ""}`,
          )
          .join("\n"),
    );
  expect(report, `${name}: serious or critical axe violations`).toEqual([]);
}

test("empty chat has no serious accessibility violations", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await expect(appPage(page).composer).toBeVisible();
  await audit(page, "empty chat", testInfo);
});

test("a streamed reply has no serious accessibility violations", async ({
  page,
  model,
}, testInfo) => {
  model.stream.queue([{ delta: "Hello, **world**" }, { done: true }]);
  await page.goto("/");
  await appPage(page).send("Say hi");
  const thread = page.getByRole("region", { name: "Conversa" });
  await expect(thread.getByText("Hello")).toBeVisible();
  await expect(thread).toHaveAttribute("aria-busy", "false");
  await audit(page, "chat with reply", testInfo);
});

test("the open sidebar on a phone has no serious violations", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.getByRole("button", { name: "Abrir menu" }).click();
  const drawer = page.getByRole("dialog").filter({
    has: page.getByRole("button", { name: "Fechar menu" }),
  });
  await expect(drawer.locator("li").first()).toBeVisible();
  // Let the slide-in finish: axe samples colors mid-transition otherwise.
  await page.waitForTimeout(600);
  await audit(page, "mobile sidebar", testInfo);
});

test("the desktop sidebar has no serious violations", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await expect(page.locator("nav li").first()).toBeVisible();
  await audit(page, "desktop sidebar", testInfo, "nav");
});

for (const tab of ["Modelo", "Conexões", "Segurança"]) {
  test(`settings tab ${tab} has no serious violations`, async ({
    page,
  }, testInfo) => {
    await page.goto("/");
    await appPage(page).openSettingsTab(tab);
    await expect(page.getByRole("dialog")).toBeVisible();
    await audit(page, `settings ${tab}`, testInfo);
  });
}

/** A reply with usage counts, so the dashboard has numbers to audit. */
async function openUsageWithData(
  page: Page,
  model: {
    queue: (reply: {
      text: string;
      usage: { inputTokens: number; outputTokens: number };
    }) => void;
  },
) {
  model.queue({
    text: "Counted reply",
    usage: { inputTokens: 1200, outputTokens: 300 },
  });
  await page.goto("/");
  await appPage(page).send("count me");
  await expect(page.getByText("Counted reply")).toBeVisible();
  const dashboard = await appPage(page).openUsage();
  await expect(dashboard.getByRole("table")).toBeVisible();
  // The reset panel, asking its question, is part of the screen too.
  await dashboard
    .getByRole("button", { name: "Zerar uso", exact: true })
    .click();
  await dashboard.getByRole("button", { name: "Zerar tudo" }).click();
  await expect(dashboard.getByRole("alert")).toBeVisible();
  // Settle the select and layout before axe samples colors.
  await page.waitForTimeout(300);
  return dashboard;
}

test("the usage dashboard has no serious violations", async ({
  page,
  model,
}, testInfo) => {
  await openUsageWithData(page, model);
  await audit(page, "usage dashboard", testInfo);
});

test("the usage dashboard on a phone has no serious violations", async ({
  page,
  model,
}, testInfo) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openUsageWithData(page, model);
  await audit(page, "mobile usage dashboard", testInfo);
});

test("the bot edit modal has no serious violations", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Editar Chief of Staff" }).click();
  await expect(page.getByRole("dialog", { name: "Editar bot" })).toBeVisible();
  await audit(page, "bot edit", testInfo);
});

test("the bot edit modal with a section open has no serious violations", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Editar Chief of Staff" }).click();
  const dialog = page.getByRole("dialog", { name: "Editar bot" });
  const chip = dialog.getByRole("button", { name: /^Memória/ });
  await chip.click();
  await expect(chip).toHaveAttribute("aria-expanded", "true");
  await page.waitForTimeout(600);
  await audit(page, "bot edit, memory open", testInfo);
});

test("the bot edit sheet on a phone has no serious violations", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.getByRole("button", { name: "Abrir menu" }).click();
  await page.getByRole("button", { name: "Editar Security" }).click();
  const dialog = page.getByRole("dialog", { name: "Editar bot" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: /^Skills/ }).click();
  await page.waitForTimeout(600);
  await audit(page, "mobile bot edit, skills open", testInfo);
});

test("the team room has no serious violations", async ({
  page,
  model,
}, testInfo) => {
  model.queue(
    { text: "@delegate Engineering: check the CI pipeline" },
    { text: "The pipeline is green." },
    { text: "Final answer: CI is healthy." },
  );
  await page.goto("/");
  await appPage(page).send("How is our CI?");
  const thread = page.getByRole("region", { name: "Conversa" });
  await expect(thread.getByText("Final answer: CI is healthy.")).toBeVisible();
  await thread.getByRole("button", { name: "Sala da equipe" }).click();
  await expect(
    page.getByRole("dialog", { name: "Sala da equipe" }),
  ).toBeVisible();
  await audit(page, "team room", testInfo);
});

// The same screens under the other built-in themes: the light base flips
// every token, so contrast has to hold there too.
for (const themeId of ["graphite", "light"]) {
  test.describe(`theme ${themeId}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(
        (id) => window.localStorage.setItem("openbot_theme", id),
        themeId,
      );
    });

    test("the bot edit modal with a section open has no serious violations", async ({
      page,
    }, testInfo) => {
      await page.goto("/");
      await page.getByRole("button", { name: "Editar Chief of Staff" }).click();
      const dialog = page.getByRole("dialog", { name: "Editar bot" });
      await dialog.getByRole("button", { name: /^Memória/ }).click();
      await page.waitForTimeout(600);
      await audit(page, `${themeId} bot edit, memory open`, testInfo);
    });

    test("empty chat has no serious violations", async ({ page }, testInfo) => {
      await page.goto("/");
      await expect(appPage(page).composer).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute(
        "data-theme",
        themeId === "light" ? "light" : "dark",
      );
      await audit(page, `${themeId} empty chat`, testInfo);
    });

    test("a streamed reply has no serious violations", async ({
      page,
      model,
    }, testInfo) => {
      model.stream.queue([{ delta: "Hello, **world**" }, { done: true }]);
      await page.goto("/");
      await appPage(page).send("Say hi");
      const thread = page.getByRole("region", { name: "Conversa" });
      await expect(thread.getByText("Hello")).toBeVisible();
      await expect(thread).toHaveAttribute("aria-busy", "false");
      await audit(page, `${themeId} chat with reply`, testInfo);
    });

    test("the settings model tab has no serious violations", async ({
      page,
    }, testInfo) => {
      await page.goto("/");
      await appPage(page).openSettingsTab("Modelo");
      await expect(page.getByRole("dialog")).toBeVisible();
      await audit(page, `${themeId} settings Modelo`, testInfo);
    });

    test("the open sidebar on a phone has no serious violations", async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto("/");
      await page.getByRole("button", { name: "Abrir menu" }).click();
      const drawer = page.getByRole("dialog").filter({
        has: page.getByRole("button", { name: "Fechar menu" }),
      });
      await expect(drawer.locator("li").first()).toBeVisible();
      await page.waitForTimeout(600);
      await audit(page, `${themeId} mobile sidebar`, testInfo);
    });

    test("the usage dashboard has no serious violations", async ({
      page,
      model,
    }, testInfo) => {
      await openUsageWithData(page, model);
      await audit(page, `${themeId} usage dashboard`, testInfo);
    });
  });
}
