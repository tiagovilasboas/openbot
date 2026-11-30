import type { Language } from "../language/language.ts";

export interface PwaStatusCopy {
  offline: string;
  installTitle: string;
  installAction: string;
  iosHint: string;
  dismiss: string;
}

const COPY: Record<Language, PwaStatusCopy> = {
  pt: {
    offline: "Sem conexão",
    installTitle: "Instalar Open Bot",
    installAction: "Instalar",
    iosHint: "Toque em Compartilhar e em Adicionar à Tela de Início",
    dismiss: "Dispensar",
  },
  en: {
    offline: "Offline",
    installTitle: "Install Open Bot",
    installAction: "Install",
    iosHint: "Tap Share, then Add to Home Screen",
    dismiss: "Dismiss",
  },
  es: {
    offline: "Sin conexión",
    installTitle: "Instalar Open Bot",
    installAction: "Instalar",
    iosHint: "Toca Compartir y Añadir a la pantalla de inicio",
    dismiss: "Cerrar",
  },
};

export function getPwaStatusCopy(language: Language): PwaStatusCopy {
  return COPY[language];
}
