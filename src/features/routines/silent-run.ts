/**
 * Silent runs: a routine that finds nothing new answers with a marker, and
 * that run leaves no message behind. A marker inside a longer report does not
 * count, so a real report is never hidden.
 */

export const NO_UPDATE_MARKER = "[[no-update]]";
export const REPORT_FAILURE_MARKER = "[[report-failure]]";
const MARKERS = [NO_UPDATE_MARKER, "[SILENT]"];

type Language = "pt" | "en" | "es";

const INSTRUCTION: Record<Language, string> = {
  pt: `Se não houver nada novo para relatar, responda apenas ${NO_UPDATE_MARKER}.`,
  en: `If there is nothing new to report, reply with ${NO_UPDATE_MARKER} only.`,
  es: `Si no hay nada nuevo que informar, responde solo ${NO_UPDATE_MARKER}.`,
};

const FAILURE_INSTRUCTION: Record<Language, string> = {
  pt: `Se não conseguir cumprir a tarefa, inclua ${REPORT_FAILURE_MARKER} na resposta e explique o motivo.`,
  en: `If you cannot complete the task, include ${REPORT_FAILURE_MARKER} in the reply and explain why.`,
  es: `Si no puedes completar la tarea, incluye ${REPORT_FAILURE_MARKER} en la respuesta y explica el motivo.`,
};

const DEFAULT_FAILURE_REASON: Record<Language, string> = {
  pt: "A rotina informou uma falha, sem detalhes.",
  en: "The routine reported a failure, without details.",
  es: "La rutina informó un fallo, sin detalles.",
};

/** Whether a reply asks to be treated as a failure (case ignored). */
export function isReportedFailure(reply: string): boolean {
  return reply.toLowerCase().includes(REPORT_FAILURE_MARKER.toLowerCase());
}

/** The reason a failure reply gives: the reply without the marker. */
export function failureReason(reply: string, language: Language): string {
  const stripped = reply
    .split(new RegExp(REPORT_FAILURE_MARKER.replace(/[[\]]/g, "\\$&"), "i"))
    .join("")
    .trim();
  return stripped || DEFAULT_FAILURE_REASON[language];
}

/** The routine prompt sent to the model, with the marker rules. */
export function routinePrompt(
  prompt: string,
  silentWhenNothingNew: boolean,
  language: Language,
): string {
  const rules = silentWhenNothingNew
    ? `${INSTRUCTION[language]} ${FAILURE_INSTRUCTION[language]}`
    : FAILURE_INSTRUCTION[language];
  return `${prompt}\n\n${rules}`;
}

/** Whether a reply is only the no-update marker (case and spaces ignored). */
export function isNothingNew(reply: string): boolean {
  const trimmed = reply.trim().toLowerCase();
  return MARKERS.some((marker) => trimmed === marker.toLowerCase());
}
