const THREAD_ID_MAX = 40;
const PREFIX = "routine-";

/** A short stable hash, for routine ids too long to fit a thread id. */
function shortHash(value: string): string {
  let h = 5381;
  for (let i = 0; i < value.length; i++) h = (h * 33 + value.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Whether a thread is one a routine writes its runs to. */
export function isRoutineThreadId(threadId: string): boolean {
  return threadId.startsWith(PREFIX);
}

/** The thread a routine's runs go to; the same routine always maps to it. */
export function routineThreadId(routineId: string): string {
  const id = `${PREFIX}${routineId}`;
  return id.length <= THREAD_ID_MAX
    ? id
    : `${PREFIX}${routineId.slice(0, 20)}-${shortHash(routineId)}`;
}
