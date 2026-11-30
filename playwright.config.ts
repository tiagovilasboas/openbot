import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Parallel checkouts each need their own port: with a shared one, a run
// reuses whatever server is already there and tests another checkout's code.
const PORT = Number(process.env.OPENBOT_E2E_PORT) || 3800;
const STUB_PORT = Number(process.env.OPENBOT_E2E_STUB_PORT) || 3900;
const isCI = Boolean(process.env.CI);
// The server keeps bots in a data dir: every run gets a fresh one, so the
// specs never touch ~/.openbot. A reused server keeps the dir it started with.
const DATA_DIR = mkdtempSync(join(tmpdir(), "openbot-e2e-"));

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: 0,
  workers: isCI ? 2 : undefined,
  reporter: isCI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
    // The service worker would answer before page.route can stub /api calls.
    serviceWorkers: "block",
    acceptDownloads: true,
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    {
      name: "chromium",
      testIgnore: [
        "stub-model.spec.ts",
        "group-approval.spec.ts",
        "conversations-persist-server.spec.ts",
        "clear-device.spec.ts",
      ],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // Both save and wipe the default bot's thread on the server's real
      // store, which one spec at a time may do: each runs in its own project.
      name: "thread-persist",
      testMatch: "conversations-persist-server.spec.ts",
      dependencies: ["chromium"],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "thread-clear",
      testMatch: "clear-device.spec.ts",
      dependencies: ["thread-persist"],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // These specs rewrite the server's saved model settings, which the
      // other real-store specs read and write too, so they run after them.
      name: "stub-model",
      testMatch: "stub-model.spec.ts",
      dependencies: ["thread-clear"],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // Also rewrites the saved model settings, so it runs after stub-model.
      name: "group-approval",
      testMatch: "group-approval.spec.ts",
      dependencies: ["stub-model"],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      // A local OpenAI-compatible model: specs that need the server to call
      // one point the app at it, so nothing reaches a real provider.
      command: "node e2e/openai-stub-server.ts",
      url: `http://127.0.0.1:${STUB_PORT}/__stub/calls`,
      reuseExistingServer: !isCI,
      env: { OPENBOT_E2E_STUB_PORT: String(STUB_PORT) },
    },
    {
      command: `npm run build && npm start -- -p ${PORT}`,
      url: `http://127.0.0.1:${PORT}`,
      reuseExistingServer: !isCI,
      timeout: 240_000,
      env: {
        OPENBOT_DATA_DIR: DATA_DIR,
        // Every parallel spec calls from 127.0.0.1, so they share one rate
        // bucket; the default 60 a minute would refuse some of them.
        OPENBOT_RATE_LIMIT: "100000",
        // The group-approval spec needs the tool route on, and the stub model
        // vouched for as tool-capable (the public catalog does not list it).
        OPENBOT_TOOLS: "1",
        OPENBOT_TOOLS_NATIVE_MODELS: "e2e-group-approval",
        // No provider on the server: the model is always the stub.
        ROUTER_URL: "",
        ROUTER_MODEL: "",
        ROUTER_API_KEY: "",
        LOCAL_MODEL_URL: "",
        LOCAL_MODEL_NAME: "",
        ANTHROPIC_API_KEY: "",
        ANTHROPIC_MODEL: "",
      },
    },
  ],
});
