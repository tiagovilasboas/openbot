import type { DatabaseSync } from "node:sqlite";
import {
  externalDataRule,
  wrapExternalText,
  type ExternalTextLanguage,
} from "../../untrusted-text/wrap-external-text.ts";
import type { ModelRequest } from "../../model/model-adapter.ts";
import { isWorkspaceBotId } from "../workspace-path.ts";
import {
  refreshWorkspaceIndex,
  searchWorkspaceIndex,
  type IndexedChunk,
} from "./workspace-index.ts";

/** Chunks offered to the model per turn, and the byte cap on their text. */
export const CONTEXT_MAX_CHUNKS = 4;
export const CONTEXT_MAX_BYTES = 6000;
const QUERY_MAX_CHARS = 500;

const LEAD_IN: Record<ExternalTextLanguage, string> = {
  pt: "Trechos de arquivos da pasta de trabalho deste bot que parecem relevantes para a última mensagem. Cada trecho traz arquivo e linhas; cite-os quando usar.",
  en: "Excerpts from files in this bot's workspace folder that look relevant to the latest message. Each shows file and lines; cite them when you use them.",
  es: "Fragmentos de archivos de la carpeta de trabajo de este bot que parecen relevantes para el último mensaje. Cada uno trae archivo y líneas; cítalos cuando los uses.",
};

/** The chunks that fit the byte budget, best first; the last is cut to fit. */
export function fitChunks(
  chunks: readonly IndexedChunk[],
  maxBytes: number,
): string[] {
  const out: string[] = [];
  let left = maxBytes;
  for (const chunk of chunks) {
    const header = `${chunk.path}:${chunk.startLine}-${chunk.endLine}\n`;
    const room = left - Buffer.byteLength(header);
    if (room < 80) break;
    let body = chunk.text;
    while (Buffer.byteLength(body) > room) body = body.slice(0, -64);
    out.push(`${header}${body}`);
    left -= Buffer.byteLength(header) + Buffer.byteLength(body) + 2;
  }
  return out;
}

/**
 * The prompt block of workspace excerpts for the user's latest message, or
 * "" when there is no workspace, no match or the index fails: chat must
 * never break because the folder could not be read.
 */
export async function buildWorkspaceContextBlock(
  db: DatabaseSync,
  root: string | null,
  botId: string,
  question: string,
  language: ExternalTextLanguage,
  maxBytes: number = CONTEXT_MAX_BYTES,
): Promise<string> {
  if (!root || !isWorkspaceBotId(botId) || !question.trim()) return "";
  try {
    await refreshWorkspaceIndex(db, root, botId);
    const hits = searchWorkspaceIndex(
      db,
      botId,
      question.slice(0, QUERY_MAX_CHARS),
      CONTEXT_MAX_CHUNKS,
    );
    const parts = fitChunks(hits, maxBytes);
    if (parts.length === 0) return "";
    return `${LEAD_IN[language]}\n${externalDataRule(language)}\n${wrapExternalText(parts.join("\n\n"))}`;
  } catch {
    return "";
  }
}

/** The request with the workspace excerpts for its last user message added. */
export async function withWorkspaceContext(
  db: DatabaseSync,
  root: string | null,
  botId: string,
  request: ModelRequest,
): Promise<ModelRequest> {
  const question =
    [...request.messages].reverse().find((m) => m.role === "user")?.text ?? "";
  const block = await buildWorkspaceContextBlock(
    db,
    root,
    botId,
    question,
    request.language,
  );
  if (!block) return request;
  return {
    ...request,
    systemPrompt: request.systemPrompt
      ? `${request.systemPrompt}\n\n${block}`
      : block,
  };
}
