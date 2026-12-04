import type { Language } from "../language/language.ts";

export interface NotificationsCopy {
  label: string;
  hint: string;
  /** Names the info button next to the toggle. */
  hintLabel: string;
  denied: string;
  unsupported: string;
}

const COPY: Record<Language, NotificationsCopy> = {
  pt: {
    label: "Avisar quando uma rotina tiver novidade",
    hintLabel: "Sobre os avisos de rotina",
    hint: "Uma notificação do sistema quando uma rotina postar algo novo. Funciona enquanto o app estiver aberto ou em segundo plano.",
    denied:
      "O navegador bloqueou as notificações. Libere nas configurações do site e tente de novo.",
    unsupported: "Este navegador não oferece notificações.",
  },
  en: {
    label: "Notify me when a routine has news",
    hintLabel: "About routine notifications",
    hint: "A system notification when a routine posts something new. Works while the app is open or in the background.",
    denied:
      "The browser blocked notifications. Allow them in the site settings and try again.",
    unsupported: "This browser does not offer notifications.",
  },
  es: {
    label: "Avisarme cuando una rutina tenga novedades",
    hintLabel: "Sobre los avisos de rutina",
    hint: "Una notificación del sistema cuando una rutina publique algo nuevo. Funciona mientras la app esté abierta o en segundo plano.",
    denied:
      "El navegador bloqueó las notificaciones. Permítelas en los ajustes del sitio e inténtalo de nuevo.",
    unsupported: "Este navegador no ofrece notificaciones.",
  },
};

export function getNotificationsCopy(language: Language): NotificationsCopy {
  return COPY[language];
}
