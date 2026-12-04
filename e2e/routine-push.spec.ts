import { appPage, expect, test } from "./app-fixture.ts";

// The routine-news switch subscribes through the real service worker.
test.use({ serviceWorkers: "allow", permissions: ["notifications"] });

const ENDPOINT = "https://fcm.googleapis.com/fcm/send/e2e-routine-push";
const SUBSCRIPTION = "/api/notifications/subscription";

test("routine news on subscribes this browser to Web Push; off unsubscribes", async ({
  page,
}) => {
  // Headless Chromium has no push service and reports notifications as
  // blocked, so a granted permission and a fake subscription stand in for
  // the browser's; everything after them (server key, save) is real.
  await page.addInitScript((endpoint) => {
    Object.defineProperty(Notification, "permission", { get: () => "granted" });
    Notification.requestPermission = async () => "granted";
    let current: unknown = null;
    PushManager.prototype.getSubscription = async () =>
      current as PushSubscription | null;
    PushManager.prototype.subscribe = async (options) => {
      current = {
        endpoint,
        options,
        unsubscribe: async () => {
          current = null;
          return true;
        },
      };
      return current as PushSubscription;
    };
  }, ENDPOINT);

  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await appPage(page).openSettingsTab("Modelo");
  const toggle = page.getByRole("switch", {
    name: "Avisar quando uma rotina tiver novidade",
  });

  const saved = page.waitForResponse(
    (r) => r.url().endsWith(SUBSCRIPTION) && r.request().method() === "POST",
  );
  await toggle.click();
  const save = await saved;
  expect(save.status()).toBe(200);
  expect(save.request().postDataJSON()).toEqual({ endpoint: ENDPOINT });
  await expect(toggle).toHaveAttribute("aria-checked", "true");

  const removed = page.waitForResponse(
    (r) => r.url().endsWith(SUBSCRIPTION) && r.request().method() === "DELETE",
  );
  await toggle.click();
  expect((await removed).status()).toBe(200);
  await expect(toggle).toHaveAttribute("aria-checked", "false");
});
