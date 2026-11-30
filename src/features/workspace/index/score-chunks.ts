// Pure lexical ranking (BM25-lite) of text chunks against a question.

export type ScorableChunk = { path: string; text: string };

const K1 = 1.2;
const B = 0.75;

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}_]{2,}/gu) ?? []).slice(0, 4000);
}

/**
 * Scores every chunk with BM25 (k1 1.2, b 0.75) over the question's distinct
 * terms; the file path counts as part of the chunk. Zero-score chunks are
 * dropped, the rest come best first (ties keep the input order).
 */
export function rankChunks<T extends ScorableChunk>(
  chunks: readonly T[],
  query: string,
  limit: number,
): { chunk: T; score: number }[] {
  const terms = [...new Set(tokenize(query))];
  if (terms.length === 0 || chunks.length === 0) return [];
  const docs = chunks.map((chunk) => tokenize(`${chunk.path} ${chunk.text}`));
  const average = docs.reduce((sum, doc) => sum + doc.length, 0) / docs.length;
  const frequency = new Map<string, number>();
  for (const term of terms) {
    frequency.set(term, docs.filter((doc) => doc.includes(term)).length);
  }
  const scored = chunks.map((chunk, index) => {
    const doc = docs[index];
    let score = 0;
    for (const term of terms) {
      const tf = doc.filter((token) => token === term).length;
      if (tf === 0) continue;
      const df = frequency.get(term) ?? 0;
      const idf = Math.log(1 + (chunks.length - df + 0.5) / (df + 0.5));
      score +=
        (idf * tf * (K1 + 1)) /
        (tf + K1 * (1 - B + (B * doc.length) / (average || 1)));
    }
    return { chunk, score };
  });
  return scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
