import type { Language } from "../language/language.ts";

/** Chip titles and read-outs of the bot editor's secondary settings. */
interface BotEditSectionsCopy {
  tabsLabel: string;
  context: string;
  advancedModel: string;
  moreOptions: string;
  filled: string;
  off: string;
  invalid: string;
  activeRoutines: (count: number) => string;
}

const BOT_EDIT_SECTIONS_COPY: Record<Language, BotEditSectionsCopy> = {
  pt: {
    tabsLabel: "Mais ajustes do bot",
    context: "Contexto de projeto",
    advancedModel: "Modelo avançado",
    moreOptions: "Mais opções",
    filled: "definido",
    off: "desligada",
    invalid: "inválido",
    activeRoutines: (count) => `${count} ${count === 1 ? "ativa" : "ativas"}`,
  },
  en: {
    tabsLabel: "More bot settings",
    context: "Project context",
    advancedModel: "Advanced model",
    moreOptions: "More options",
    filled: "set",
    off: "off",
    invalid: "invalid",
    activeRoutines: (count) => `${count} active`,
  },
  es: {
    tabsLabel: "Más ajustes del bot",
    context: "Contexto del proyecto",
    advancedModel: "Modelo avanzado",
    moreOptions: "Más opciones",
    filled: "definido",
    off: "desactivada",
    invalid: "inválido",
    activeRoutines: (count) => `${count} ${count === 1 ? "activa" : "activas"}`,
  },
};

export function getBotEditSectionsCopy(
  language: Language,
): BotEditSectionsCopy {
  return BOT_EDIT_SECTIONS_COPY[language];
}
