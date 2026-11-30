// Pure: splits a text file into line-ranged chunks for the workspace index.

export type TextChunk = { startLine: number; endLine: number; text: string };

/** A chunk holds about this many characters; a longer line is cut in pieces. */
export const CHUNK_MAX_CHARS = 1200;

/** Lines are 1-based and inclusive, so a chunk can be cited as path:a-b. */
export function chunkText(
  text: string,
  maxChars: number = CHUNK_MAX_CHARS,
): TextChunk[] {
  const chunks: TextChunk[] = [];
  let parts: string[] = [];
  let size = 0;
  let start = 1;
  let last = 1;
  const flush = () => {
    const body = parts.join("\n").trim();
    if (body) chunks.push({ startLine: start, endLine: last, text: body });
    parts = [];
    size = 0;
  };
  text.split(/\r?\n/).forEach((line, index) => {
    const number = index + 1;
    for (let at = 0; at === 0 || at < line.length; at += maxChars) {
      const piece = line.slice(at, at + maxChars);
      if (size > 0 && size + piece.length + 1 > maxChars) flush();
      if (parts.length === 0) start = number;
      parts.push(piece);
      size += piece.length + 1;
      last = number;
    }
  });
  flush();
  return chunks;
}
