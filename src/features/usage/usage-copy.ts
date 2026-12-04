import type { ChatLanguage } from "../chat/respond-to-message.ts";
import type { UsagePeriod } from "./usage-aggregate.ts";
import type { UsageOrigin } from "./usage-origin.ts";

/** Which list the breakdown card shows. */
export type UsageView = "bot" | "model" | "origin";

/** Copy for the Usage dashboard. One entry per language. */
export interface UsageCopy {
  title: string;
  /** One line under the title. */
  summary: string;
  back: string;
  /** Accessible name of the info buttons. */
  moreInfo: string;
  deviceNote: string;
  noBots: string;
  noReplies: string;
  emptyDashboard: string;
  input: string;
  output: string;
  /** Column and card label for the number of replies. */
  repliesLabel: string;
  kpiGroup: string;
  costLabel: string;
  replies: (count: number) => string;
  withoutData: (count: number) => string;
  resetMenu: string;
  resetScope: string;
  resetAllBots: string;
  reset: (botName: string) => string;
  resetShort: string;
  resetAll: string;
  confirmBot: string;
  confirmAll: string;
  confirmAction: string;
  cancel: string;
  periodGroup: string;
  /** Short label on the period select; `periodLabel` names the window. */
  periodShort: Record<UsagePeriod, string>;
  periodLabel: Record<UsagePeriod, string>;
  viewBy: string;
  viewLabel: Record<UsageView, string>;
  viewColumn: Record<UsageView, string>;
  breakdownTitle: string;
  originLabel: Record<UsageOrigin, string>;
  noRepliesInPeriod: string;
  unknownModel: string;
  otherModels: string;
  /** Hidden prefix of a bot's model rows, so a screen reader hears the bot. */
  modelRowPrefix: (botName: string) => string;
  /** Lead-in of the one line that lists bots with no replies in the period. */
  idleBots: string;
  /** Shown where the provider gave no USD figure; never a $0. */
  costNotReported: string;
  costMissing: (count: number) => string;
  costNote: string;
  byDayTitle: string;
  byDayCaption: string;
  dayEntry: (day: string, summary: string) => string;
  inHeader: string;
  outHeader: string;
  costHeader: string;
}

const PT: UsageCopy = {
  title: "Uso",
  summary: "Tokens e custo que os provedores informaram. Nada é estimado.",
  back: "Voltar ao chat",
  moreInfo: "Mais sobre o uso",
  deviceNote:
    "Fica só neste navegador e não entra no backup. Chamadas feitas pelo servidor (rotinas, grupos e automação) também entram na conta.",
  noBots: "Nenhum bot ainda.",
  noReplies: "Nenhuma resposta contada ainda.",
  emptyDashboard:
    "Nenhuma resposta contada ainda. O uso aparece aqui depois da primeira conversa.",
  input: "entrada",
  output: "saída",
  repliesLabel: "Respostas",
  kpiGroup: "Totais do período",
  costLabel: "Custo (USD)",
  replies: (count) => (count === 1 ? "1 resposta" : `${count} respostas`),
  withoutData: (count) =>
    count === 1
      ? "1 resposta sem dados de uso"
      : `${count} respostas sem dados de uso`,
  resetMenu: "Zerar uso",
  resetScope: "O que zerar",
  resetAllBots: "Todos os bots",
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
  viewBy: "Ver por",
  viewLabel: { bot: "Bot", model: "Modelo", origin: "Onde rodou" },
  viewColumn: { bot: "Bot", model: "Modelo", origin: "Onde rodou" },
  breakdownTitle: "Detalhe",
  originLabel: {
    chat: "Chat no navegador",
    routine: "Rotinas",
    group: "Grupos",
    automation: "Automação",
  },
  noRepliesInPeriod: "Nenhuma resposta neste período.",
  unknownModel: "Modelo não registrado",
  otherModels: "Outros modelos",
  modelRowPrefix: (botName) => `${botName}, modelo: `,
  idleBots: "Sem uso no período:",
  costNotReported: "custo não informado",
  costMissing: (count) =>
    count === 1
      ? "custo não informado em 1 resposta"
      : `custo não informado em ${count} respostas`,
  costNote:
    "O valor em USD é o que o provedor informou em cada resposta (o OpenRouter informa; outros provedores, como um endpoint compatível com OpenAI ou o login do ChatGPT, não). Nada é estimado.",
  byDayTitle: "Últimos 14 dias",
  byDayCaption: "Tokens por dia, de todos os bots",
  dayEntry: (day, summary) => `${day}: ${summary}`,
  inHeader: "Entrada",
  outHeader: "Saída",
  costHeader: "USD",
};

const EN: UsageCopy = {
  title: "Usage",
  summary:
    "Tokens and cost as the providers reported them. Nothing is guessed.",
  back: "Back to chat",
  moreInfo: "More about usage",
  deviceNote:
    "It stays in this browser and is not part of the backup. Calls the server makes (routines, groups and automation) are counted too.",
  noBots: "No bots yet.",
  noReplies: "No replies counted yet.",
  emptyDashboard:
    "No replies counted yet. Usage shows up here after the first conversation.",
  input: "in",
  output: "out",
  repliesLabel: "Replies",
  kpiGroup: "Totals for the period",
  costLabel: "Cost (USD)",
  replies: (count) => (count === 1 ? "1 reply" : `${count} replies`),
  withoutData: (count) =>
    count === 1
      ? "1 reply without usage data"
      : `${count} replies without usage data`,
  resetMenu: "Reset usage",
  resetScope: "What to reset",
  resetAllBots: "All bots",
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
  viewBy: "View by",
  viewLabel: { bot: "Bot", model: "Model", origin: "Where it ran" },
  viewColumn: { bot: "Bot", model: "Model", origin: "Where it ran" },
  breakdownTitle: "Breakdown",
  originLabel: {
    chat: "Browser chat",
    routine: "Routines",
    group: "Groups",
    automation: "Automation",
  },
  noRepliesInPeriod: "No replies in this period.",
  unknownModel: "Model not recorded",
  otherModels: "Other models",
  modelRowPrefix: (botName) => `${botName}, model: `,
  idleBots: "No use in this period:",
  costNotReported: "cost not reported",
  costMissing: (count) =>
    count === 1
      ? "cost not reported for 1 reply"
      : `cost not reported for ${count} replies`,
  costNote:
    "The USD figure is what the provider reported for each reply (OpenRouter does; others, such as an OpenAI-compatible endpoint or the ChatGPT sign-in, do not). Nothing is estimated.",
  byDayTitle: "Last 14 days",
  byDayCaption: "Tokens per day, all bots",
  dayEntry: (day, summary) => `${day}: ${summary}`,
  inHeader: "In",
  outHeader: "Out",
  costHeader: "USD",
};

const ES: UsageCopy = {
  title: "Uso",
  summary:
    "Tokens y costo según lo informado por los proveedores. No se estima nada.",
  back: "Volver al chat",
  moreInfo: "Más sobre el uso",
  deviceNote:
    "Se queda solo en este navegador y no entra en la copia de seguridad. Las llamadas que hace el servidor (rutinas, grupos y automatización) también cuentan.",
  noBots: "Aún no hay bots.",
  noReplies: "Aún no hay respuestas contadas.",
  emptyDashboard:
    "Aún no hay respuestas contadas. El uso aparece aquí después de la primera conversación.",
  input: "entrada",
  output: "salida",
  repliesLabel: "Respuestas",
  kpiGroup: "Totales del período",
  costLabel: "Costo (USD)",
  replies: (count) => (count === 1 ? "1 respuesta" : `${count} respuestas`),
  withoutData: (count) =>
    count === 1
      ? "1 respuesta sin datos de uso"
      : `${count} respuestas sin datos de uso`,
  resetMenu: "Reiniciar uso",
  resetScope: "Qué reiniciar",
  resetAllBots: "Todos los bots",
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
  viewBy: "Ver por",
  viewLabel: { bot: "Bot", model: "Modelo", origin: "Dónde se ejecutó" },
  viewColumn: { bot: "Bot", model: "Modelo", origin: "Dónde se ejecutó" },
  breakdownTitle: "Detalle",
  originLabel: {
    chat: "Chat en el navegador",
    routine: "Rutinas",
    group: "Grupos",
    automation: "Automatización",
  },
  noRepliesInPeriod: "Ninguna respuesta en este período.",
  unknownModel: "Modelo no registrado",
  otherModels: "Otros modelos",
  modelRowPrefix: (botName) => `${botName}, modelo: `,
  idleBots: "Sin uso en este período:",
  costNotReported: "costo no informado",
  costMissing: (count) =>
    count === 1
      ? "costo no informado en 1 respuesta"
      : `costo no informado en ${count} respuestas`,
  costNote:
    "El valor en USD es lo que el proveedor informó en cada respuesta (OpenRouter lo informa; otros, como un endpoint compatible con OpenAI o el inicio de sesión de ChatGPT, no). No se estima nada.",
  byDayTitle: "Últimos 14 días",
  byDayCaption: "Tokens por día, de todos los bots",
  dayEntry: (day, summary) => `${day}: ${summary}`,
  inHeader: "Entrada",
  outHeader: "Salida",
  costHeader: "USD",
};

const USAGE_COPY: Record<ChatLanguage, UsageCopy> = { pt: PT, en: EN, es: ES };

export function getUsageCopy(language: ChatLanguage): UsageCopy {
  return USAGE_COPY[language];
}
