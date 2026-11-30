import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  migrate,
  type MigrationStep,
} from "../../../shared/local-store/migrate.ts";
import { deleteProviderKey } from "../../key-vault/provider-key-repository.ts";
import { endpointOriginOf } from "./custom-endpoint-validation.ts";

export const CUSTOM_ENDPOINTS_DOMAIN = "custom-endpoints";

export const CUSTOM_ENDPOINTS_MIGRATIONS: readonly MigrationStep[] = [
  `CREATE TABLE custom_endpoints (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    base_url TEXT NOT NULL,
    default_model TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
];

export function migrateCustomEndpoints(db: DatabaseSync): void {
  migrate(db, CUSTOM_ENDPOINTS_DOMAIN, CUSTOM_ENDPOINTS_MIGRATIONS);
}

export type CustomEndpoint = {
  id: string;
  name: string;
  baseUrl: string;
  defaultModel: string | null;
  createdAt: number;
  updatedAt: number;
};

export type SaveCustomEndpointInput = {
  id?: string;
  name: string;
  baseUrl: string;
  defaultModel?: string | null;
};

type Row = {
  id: string;
  name: string;
  base_url: string;
  default_model: string | null;
  created_at: number;
  updated_at: number;
};

function toEndpoint(row: Row): CustomEndpoint {
  return {
    id: row.id,
    name: row.name,
    baseUrl: row.base_url,
    defaultModel: row.default_model,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listCustomEndpoints(db: DatabaseSync): CustomEndpoint[] {
  const rows = db
    .prepare(
      "SELECT id, name, base_url, default_model, created_at, updated_at FROM custom_endpoints ORDER BY created_at ASC, name ASC",
    )
    .all() as Row[];
  return rows.map(toEndpoint);
}

export function saveCustomEndpoint(
  db: DatabaseSync,
  input: SaveCustomEndpointInput,
  now: number = Date.now(),
): CustomEndpoint {
  const id = input.id?.trim() || randomUUID();
  const defaultModel = input.defaultModel ?? null;
  db.prepare(
    `INSERT INTO custom_endpoints (id, name, base_url, default_model, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       base_url = excluded.base_url,
       default_model = excluded.default_model,
       updated_at = excluded.updated_at`,
  ).run(id, input.name, input.baseUrl, defaultModel, now, now);
  const saved = db
    .prepare(
      "SELECT id, name, base_url, default_model, created_at, updated_at FROM custom_endpoints WHERE id = ?",
    )
    .get(id) as Row;
  return toEndpoint(saved);
}

function hasProviderKeysTable(db: DatabaseSync): boolean {
  return (
    db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'provider_keys'",
      )
      .get() !== undefined
  );
}

export function deleteCustomEndpoint(db: DatabaseSync, id: string): boolean {
  const existing = db
    .prepare("SELECT base_url FROM custom_endpoints WHERE id = ?")
    .get(id) as { base_url: string } | undefined;
  if (!existing) return false;

  db.prepare("DELETE FROM custom_endpoints WHERE id = ?").run(id);
  const origin = endpointOriginOf(existing.base_url);
  const remaining = db
    .prepare("SELECT base_url FROM custom_endpoints")
    .all() as { base_url: string }[];
  const stillUsed = remaining.some(
    (row) => endpointOriginOf(row.base_url) === origin,
  );
  if (!stillUsed && hasProviderKeysTable(db)) {
    deleteProviderKey(db, "router", origin);
  }
  return true;
}
