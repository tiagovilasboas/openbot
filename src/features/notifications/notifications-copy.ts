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
    hint: "Uma notificação do sistema quando uma rotina postar algo novo, mesmo com o app fechado se o navegador oferecer push. O aviso só leva um sinal; o texto vem do seu servidor.",
    denied:
      "O navegador bloqueou as notificações. Libere nas configurações do site e tente de novo.",
    unsupported: "Este navegador não oferece notificações.",
  },
  en: {
    label: "Notify me when a routine has news",
    hintLabel: "About routine notifications",
    hint: "A system notification when a routine posts something new, even with the app closed if the browser offers push. The push only carries a signal; the text comes from your server.",
    denied:
      "The browser blocked notifications. Allow them in the site settings and try again.",
    unsupported: "This browser does not offer notifications.",
  },
  es: {
    label: "Avisarme cuando una rutina tenga novedades",
    hintLabel: "Sobre los avisos de rutina",
    hint: "Una notificación del sistema cuando una rutina publique algo nuevo, incluso con la app cerrada si el navegador ofrece push. El aviso solo lleva una señal; el texto viene de tu servidor.",
    denied:
      "El navegador bloqueó las notificaciones. Permítelas en los ajustes del sitio e inténtalo de nuevo.",
    unsupported: "Este navegador no ofrece notificaciones.",
  },
};

export function getNotificationsCopy(language: Language): NotificationsCopy {
  return COPY[language];
}
