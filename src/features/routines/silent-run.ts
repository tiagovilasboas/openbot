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
  pt: `Se não conseguir cumprir a tarefa, comece a resposta com ${REPORT_FAILURE_MARKER} e explique o motivo.`,
  en: `If you cannot complete the task, start the reply with ${REPORT_FAILURE_MARKER} and explain why.`,
  es: `Si no puedes completar la tarea, empieza la respuesta con ${REPORT_FAILURE_MARKER} y explica el motivo.`,
};

const DEFAULT_FAILURE_REASON: Record<Language, string> = {
  pt: "A rotina informou uma falha, sem detalhes.",
  en: "The routine reported a failure, without details.",
  es: "La rutina informó un fallo, sin detalles.",
};

/**
 * Whether a reply asks to be treated as a failure: the marker opens or closes
 * the reply (case ignored), so a marker quoted mid-text does not count.
 */
export function isReportedFailure(reply: string): boolean {
  const trimmed = reply.trim().toLowerCase();
  const marker = REPORT_FAILURE_MARKER.toLowerCase();
  return trimmed.startsWith(marker) || trimmed.endsWith(marker);
}

/** The failure rule, sent with the bot's system prompt, not the task text. */
export function failureRule(language: Language): string {
  return FAILURE_INSTRUCTION[language];
}

/** The reason a failure reply gives: the reply without the marker. */
export function failureReason(reply: string, language: Language): string {
  const stripped = reply
    .split(new RegExp(REPORT_FAILURE_MARKER.replace(/[[\]]/g, "\\$&"), "i"))
    .join("")
    .trim();
  return stripped || DEFAULT_FAILURE_REASON[language];
}

/** The routine prompt sent to the model, with the no-update rule if silent. */
export function routinePrompt(
  prompt: string,
  silentWhenNothingNew: boolean,
  language: Language,
): string {
  return silentWhenNothingNew
    ? `${prompt}\n\n${INSTRUCTION[language]}`
    : prompt;
}

/** Whether a reply is only the no-update marker (case and spaces ignored). */
export function isNothingNew(reply: string): boolean {
  const trimmed = reply.trim().toLowerCase();
  return MARKERS.some((marker) => trimmed === marker.toLowerCase());
}
