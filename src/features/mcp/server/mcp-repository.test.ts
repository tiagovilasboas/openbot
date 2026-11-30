import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { openLocalStore } from "../../../shared/local-store/local-store.ts";
import {
  migrateKeyVault,
  readProviderKey,
} from "../../key-vault/provider-key-repository.ts";
import {
  deleteMcpServer,
  getMcpServer,
  listMcpServers,
  mcpProviderKey,
  migrateMcp,
  updateMcpServer,
  upsertMcpServer,
} from "./mcp-repository.ts";

function setupVault() {
  const dir = mkdtempSync(join(tmpdir(), "openbot-mcp-repo-"));
  const db = openLocalStore(dir);
  migrateKeyVault(db);
  migrateMcp(db);
  const masterKey = randomBytes(32);
  return {
    db,
    masterKey,
    cleanup: () => {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

const publicLookup = async () => ["93.184.216.34"];

test("upsertMcpServer validates name, URL, allowPrivate and encrypts bearer token in key-vault", async () => {
  const { db, masterKey, cleanup } = setupVault();
  try {
    const badName = await upsertMcpServer(db, masterKey, {
      name: "Bad Name!",
      url: "https://mcp.example/mcp",
    });
    assert.deepEqual(badName, { ok: false, code: "invalid_name" });

    const badCreds = await upsertMcpServer(db, masterKey, {
      name: "creds",
      url: "https://user:pass@mcp.example/mcp",
    });
    assert.deepEqual(badCreds, { ok: false, code: "bad_url" });

    const privateBlocked = await upsertMcpServer(db, masterKey, {
      name: "local",
      url: "http://127.0.0.1:9000/mcp",
      allowPrivate: false,
    });
    assert.deepEqual(privateBlocked, { ok: false, code: "blocked_address" });

    const privateAllowed = await upsertMcpServer(db, masterKey, {
      name: "local",
      url: "http://127.0.0.1:9000/mcp",
      allowPrivate: true,
      authMode: "bearer",
      token: "local-secret-token",
    });
    assert.ok(privateAllowed.ok);
    assert.equal(privateAllowed.value.allowPrivate, true);
    assert.equal(privateAllowed.value.authMode, "bearer");

    // Token is encrypted in key-vault, never stored in mcp_servers.
    assert.equal(
      readProviderKey(
        db,
        masterKey,
        mcpProviderKey("local"),
        "http://127.0.0.1:9000",
      ),
      "local-secret-token",
    );
    const cols = db.prepare("PRAGMA table_info(mcp_servers)").all() as {
      name: string;
    }[];
    assert.equal(
      cols.some((c) => c.name.includes("token")),
      false,
    );

    const pub = await upsertMcpServer(
      db,
      masterKey,
      {
        name: "linear",
        url: "https://mcp.example/mcp",
        authMode: "none",
      },
      { lookup: publicLookup },
    );
    assert.ok(pub.ok);
    assert.equal(listMcpServers(db).length, 2);
  } finally {
    cleanup();
  }
});

test("upsertMcpServer enforces MCP_MAX_SERVERS across env + DB and env name conflicts", async () => {
  const { db, masterKey, cleanup } = setupVault();
  try {
    const conflict = await upsertMcpServer(
      db,
      masterKey,
      { name: "env_srv", url: "https://mcp.example/mcp" },
      {
        envServerCount: 1,
        envNames: new Set(["env_srv"]),
        lookup: publicLookup,
      },
    );
    assert.deepEqual(conflict, { ok: false, code: "env_server_conflict" });

    const capped = await upsertMcpServer(
      db,
      masterKey,
      { name: "ninth", url: "https://mcp.example/mcp" },
      { envServerCount: 8, lookup: publicLookup },
    );
    assert.deepEqual(capped, { ok: false, code: "max_servers_reached" });
  } finally {
    cleanup();
  }
});

test("updateMcpServer and deleteMcpServer manage state and clean up vault artifacts", async () => {
  const { db, masterKey, cleanup } = setupVault();
  try {
    await upsertMcpServer(
      db,
      masterKey,
      {
        name: "srv",
        url: "https://mcp.example/mcp",
        authMode: "bearer",
        token: "tok-1",
      },
      { lookup: publicLookup },
    );

    const toggled = await updateMcpServer(
      db,
      masterKey,
      "srv",
      { enabled: false, authMode: "none" },
      { lookup: publicLookup },
    );
    assert.ok(toggled.ok);
    assert.equal(toggled.value.enabled, false);
    assert.equal(
      readProviderKey(
        db,
        masterKey,
        mcpProviderKey("srv"),
        "https://mcp.example",
      ),
      undefined,
    );

    assert.equal(deleteMcpServer(db, "srv"), true);
    assert.equal(getMcpServer(db, "srv"), undefined);
    assert.equal(deleteMcpServer(db, "srv"), false);
  } finally {
    cleanup();
  }
});
