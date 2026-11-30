import type { ChatLanguage } from "../chat/respond-to-message.ts";
import type { UsagePeriod } from "./usage-aggregate.ts";
import type { UsageOrigin } from "./usage-origin.ts";

/** Copy for the Usage tab of Settings. One entry per language. */
export interface UsageCopy {
  title: string;
  description: string;
  deviceNote: string;
  noBots: string;
  noReplies: string;
  overallTotal: string;
  total: string;
  input: string;
  output: string;
  replies: (count: number) => string;
  withoutData: (count: number) => string;
  reset: (botName: string) => string;
  /** Visible label of the per-bot reset; `reset` stays its accessible name. */
  resetShort: string;
  resetAll: string;
  confirmBot: string;
  confirmAll: string;
  confirmAction: string;
  cancel: string;
  periodGroup: string;
  /** Short label on the switch; `periodLabel` names the window in the totals. */
  periodShort: Record<UsagePeriod, string>;
  periodLabel: Record<UsagePeriod, string>;
  byModelTitle: string;
  byModelHint: string;
  byOriginTitle: string;
  byOriginHint: string;
  originLabel: Record<UsageOrigin, string>;
  noRepliesInPeriod: string;
  unknownModel: string;
  otherModels: string;
  /** Shown where the provider gave no USD figure; never a $0. */
  costNotReported: string;
  costMissing: (count: number) => string;
  costNote: string;
  modelsToggle: string;
  byDayTitle: string;
  byDayCaption: string;
  dayHeader: string;
  tokensHeader: string;
  costHeader: string;
}

const PT: UsageCopy = {
  title: "Uso por bot",
  description:
    "Quantos tokens cada bot usou. O número vem do provedor; quando ele não informa, nada é estimado.",
  deviceNote:
    "Fica só neste navegador e não entra no backup. Chamadas feitas pelo servidor (rotinas, grupos e automação) também entram na conta.",
  noBots: "Nenhum bot ainda.",
  noReplies: "Nenhuma resposta contada ainda.",
  overallTotal: "Total geral",
  total: "Total",
  input: "entrada",
  output: "saída",
  replies: (count) => (count === 1 ? "1 resposta" : `${count} respostas`),
  withoutData: (count) =>
    count === 1
      ? "1 resposta sem dados de uso"
      : `${count} respostas sem dados de uso`,
  reset: (botName) => `Zerar uso de ${botName}`,
  resetShort: "Zerar",
  resetAll: "Zerar tudo",
  confirmBot: "Zerar o uso deste bot?",
  confirmAll: "Zerar o uso de todos os bots?",
  confirmAction: "Sim, zerar",
  cancel: "Cancelar",
  periodGroup: "Período",
  periodShort: { today: "Hoje", week: "7 dias", month: "30 dias", all: "Tudo" },
  periodLabel: {
    today: "Hoje",
    week: "Últimos 7 dias",
    month: "Últimos 30 dias",
    all: "Todo o período",
  },
  byModelTitle: "Por modelo",
  byModelHint: "Modelo que respondeu, no período escolhido.",
  byOriginTitle: "Onde rodou",
  byOriginHint: "De onde vieram as chamadas, no período escolhido.",
  originLabel: {
    chat: "Chat no navegador",
    routine: "Rotinas",
    group: "Grupos",
    automation: "Automação",
  },
  noRepliesInPeriod: "Nenhuma resposta neste período.",
  unknownModel: "Modelo não registrado",
  otherModels: "Outros modelos",
  costNotReported: "custo não informado",
  costMissing: (count) =>
    count === 1
      ? "custo não informado em 1 resposta"
      : `custo não informado em ${count} respostas`,
  costNote:
    "O valor em USD é o que o provedor informou em cada resposta (o OpenRouter informa; outros provedores, como um endpoint compatível com OpenAI ou o login do ChatGPT, não). Nada é estimado.",
  modelsToggle: "Modelos",
  byDayTitle: "Por dia",
  byDayCaption: "Uso dos últimos 14 dias, de todos os bots",
  dayHeader: "Dia",
  tokensHeader: "Tokens (entrada · saída)",
  costHeader: "USD informado",
};

const EN: UsageCopy = {
  title: "Usage per bot",
  description:
    "How many tokens each bot used. The number comes from the provider; when it reports none, nothing is guessed.",
  deviceNote:
    "It stays in this browser and is not part of the backup. Calls the server makes (routines, groups and automation) are counted too.",
  noBots: "No bots yet.",
  noReplies: "No replies counted yet.",
  overallTotal: "Grand total",
  total: "Total",
  input: "in",
  output: "out",
  replies: (count) => (count === 1 ? "1 reply" : `${count} replies`),
  withoutData: (count) =>
    count === 1
      ? "1 reply without usage data"
      : `${count} replies without usage data`,
  reset: (botName) => `Reset usage of ${botName}`,
  resetShort: "Reset",
  resetAll: "Reset all",
  confirmBot: "Reset this bot's usage?",
  confirmAll: "Reset the usage of all bots?",
  confirmAction: "Yes, reset",
  cancel: "Cancel",
  periodGroup: "Period",
  periodShort: { today: "Today", week: "7 days", month: "30 days", all: "All" },
  periodLabel: {
    today: "Today",
    week: "Last 7 days",
    month: "Last 30 days",
    all: "All time",
  },
  byModelTitle: "By model",
  byModelHint: "The model that answered, over the chosen period.",
  byOriginTitle: "Where it ran",
  byOriginHint: "Where the calls came from, over the chosen period.",
  originLabel: {
    chat: "Browser chat",
    routine: "Routines",
    group: "Groups",
    automation: "Automation",
  },
  noRepliesInPeriod: "No replies in this period.",
  unknownModel: "Model not recorded",
  otherModels: "Other models",
  costNotReported: "cost not reported",
  costMissing: (count) =>
    count === 1
      ? "cost not reported for 1 reply"
      : `cost not reported for ${count} replies`,
  costNote:
    "The USD figure is what the provider reported for each reply (OpenRouter does; others, such as an OpenAI-compatible endpoint or the ChatGPT sign-in, do not). Nothing is estimated.",
  modelsToggle: "Models",
  byDayTitle: "By day",
  byDayCaption: "Usage over the last 14 days, all bots",
  dayHeader: "Day",
  tokensHeader: "Tokens (in · out)",
  costHeader: "USD reported",
};

const ES: UsageCopy = {
  title: "Uso por bot",
  description:
    "Cuántos tokens usó cada bot. El número viene del proveedor; cuando no lo informa, no se estima nada.",
  deviceNote:
    "Se queda solo en este navegador y no entra en la copia de seguridad. Las llamadas que hace el servidor (rutinas, grupos y automatización) también cuentan.",
  noBots: "Aún no hay bots.",
  noReplies: "Aún no hay respuestas contadas.",
  overallTotal: "Total general",
  total: "Total",
  input: "entrada",
  output: "salida",
  replies: (count) => (count === 1 ? "1 respuesta" : `${count} respuestas`),
  withoutData: (count) =>
    count === 1
      ? "1 respuesta sin datos de uso"
      : `${count} respuestas sin datos de uso`,
  reset: (botName) => `Reiniciar el uso de ${botName}`,
  resetShort: "Reiniciar",
  resetAll: "Reiniciar todo",
  confirmBot: "¿Reiniciar el uso de este bot?",
  confirmAll: "¿Reiniciar el uso de todos los bots?",
  confirmAction: "Sí, reiniciar",
  cancel: "Cancelar",
  periodGroup: "Período",
  periodShort: { today: "Hoy", week: "7 días", month: "30 días", all: "Todo" },
  periodLabel: {
    today: "Hoy",
    week: "Últimos 7 días",
    month: "Últimos 30 días",
    all: "Todo el período",
  },
  byModelTitle: "Por modelo",
  byModelHint: "El modelo que respondió, en el período elegido.",
  byOriginTitle: "Dónde se ejecutó",
  byOriginHint: "De dónde vinieron las llamadas, en el período elegido.",
  originLabel: {
    chat: "Chat en el navegador",
    routine: "Rutinas",
    group: "Grupos",
    automation: "Automatización",
  },
  noRepliesInPeriod: "Ninguna respuesta en este período.",
  unknownModel: "Modelo no registrado",
  otherModels: "Otros modelos",
  costNotReported: "costo no informado",
  costMissing: (count) =>
    count === 1
      ? "costo no informado en 1 respuesta"
      : `costo no informado en ${count} respuestas`,
  costNote:
    "El valor en USD es lo que el proveedor informó en cada respuesta (OpenRouter lo informa; otros, como un endpoint compatible con OpenAI o el inicio de sesión de ChatGPT, no). No se estima nada.",
  modelsToggle: "Modelos",
  byDayTitle: "Por día",
  byDayCaption: "Uso de los últimos 14 días, de todos los bots",
  dayHeader: "Día",
  tokensHeader: "Tokens (entrada · salida)",
  costHeader: "USD informado",
};

const USAGE_COPY: Record<ChatLanguage, UsageCopy> = { pt: PT, en: EN, es: ES };

export function getUsageCopy(language: ChatLanguage): UsageCopy {
  return USAGE_COPY[language];
}
