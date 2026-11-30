import { readFile } from "node:fs/promises";
import type { DatabaseSync } from "node:sqlite";
import { listWorkspaceFiles } from "../server/workspace-files.ts";
import { resolveInWorkspace } from "../server/workspace-tools.ts";
import { chunkText } from "./chunk-text.ts";
import { rankChunks } from "./score-chunks.ts";
import { ensureWorkspaceIndexSchema } from "./workspace-index-schema.ts";

/** Larger files stay out of the index; the read tool can still open them. */
export const INDEX_FILE_MAX_BYTES = 128 * 1024;

export type IndexedChunk = {
  path: string;
  startLine: number;
  endLine: number;
  text: string;
};

type FileRow = { path: string; bytes: number; modified_ms: number };

/**
 * Brings the bot's index in line with its folder: new or changed files (size
 * or mtime) are re-read and re-chunked, vanished ones dropped. Every file
 * goes through the workspace path guard, so a link cannot reach outside.
 */
export async function refreshWorkspaceIndex(
  db: DatabaseSync,
  root: string,
  botId: string,
): Promise<void> {
  ensureWorkspaceIndexSchema(db);
  const files = await listWorkspaceFiles(root, botId);
  if (!files) return;
  const known = new Map(
    (
      db
        .prepare(
          "SELECT path, bytes, modified_ms FROM workspace_index_files WHERE bot_id = ?",
        )
        .all(botId) as FileRow[]
    ).map((row) => [row.path, row]),
  );
  const live = new Set(files.map((file) => file.path));
  const drop = (path: string) => {
    db.prepare(
      "DELETE FROM workspace_index_files WHERE bot_id = ? AND path = ?",
    ).run(botId, path);
    db.prepare(
      "DELETE FROM workspace_index_chunks WHERE bot_id = ? AND path = ?",
    ).run(botId, path);
  };
  for (const path of known.keys()) if (!live.has(path)) drop(path);
  for (const file of files) {
    const before = known.get(file.path);
    if (
      before &&
      before.bytes === file.bytes &&
      before.modified_ms === file.modifiedAt
    ) {
      continue;
    }
    const text =
      file.bytes > 0 && file.bytes <= INDEX_FILE_MAX_BYTES
        ? await readTextFile(root, botId, file.path)
        : null;
    db.exec("BEGIN");
    try {
      drop(file.path);
      // A skipped file is still recorded, so it is not re-read every turn.
      db.prepare(
        "INSERT INTO workspace_index_files (bot_id, path, bytes, modified_ms) VALUES (?, ?, ?, ?)",
      ).run(botId, file.path, file.bytes, file.modifiedAt);
      const insert = db.prepare(
        "INSERT INTO workspace_index_chunks (bot_id, path, ord, start_line, end_line, text) VALUES (?, ?, ?, ?, ?, ?)",
      );
      (text ? chunkText(text) : []).forEach((chunk, ord) => {
        insert.run(
          botId,
          file.path,
          ord,
          chunk.startLine,
          chunk.endLine,
          chunk.text,
        );
      });
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}

/** The file's text, or null for a binary or an unreadable file. */
async function readTextFile(
  root: string,
  botId: string,
  relative: string,
): Promise<string | null> {
  const resolved = await resolveInWorkspace(root, botId, relative);
  if (!resolved.ok) return null;
  const bytes = await readFile(/* turbopackIgnore: true */ resolved.full).catch(
    () => null,
  );
  if (!bytes || bytes.subarray(0, 8000).includes(0)) return null;
  return bytes.toString("utf8");
}

/** The chunks of the bot's index that best match the question. */
export function searchWorkspaceIndex(
  db: DatabaseSync,
  botId: string,
  query: string,
  limit: number,
): IndexedChunk[] {
  ensureWorkspaceIndexSchema(db);
  const rows = db
    .prepare(
      "SELECT path, start_line, end_line, text FROM workspace_index_chunks WHERE bot_id = ? ORDER BY path, ord",
    )
    .all(botId) as {
    path: string;
    start_line: number;
    end_line: number;
    text: string;
  }[];
  const chunks: IndexedChunk[] = rows.map((row) => ({
    path: row.path,
    startLine: row.start_line,
    endLine: row.end_line,
    text: row.text,
  }));
  return rankChunks(chunks, query, limit).map((entry) => entry.chunk);
}
