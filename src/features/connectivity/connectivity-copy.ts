import type { Language } from "../language/language.ts";

interface ConnectivityCopy {
  offline: string;
  syncing: string;
  /** Why sending to the model is disabled while offline. */
  composerReason: string;
}

export const connectivityCopy: Record<Language, ConnectivityCopy> = {
  pt: {
    offline:
      "Você está offline. Suas alterações ficam salvas aqui e serão enviadas quando a conexão voltar.",
    syncing: "Conexão de volta. Sincronizando…",
    composerReason: "Sem conexão: falar com o modelo precisa do servidor",
  },
  en: {
    offline:
      "You are offline. Your changes are saved here and will be sent when the connection is back.",
    syncing: "Back online. Syncing…",
    composerReason: "Offline: talking to the model needs the server",
  },
  es: {
    offline:
      "Estás sin conexión. Tus cambios se guardan aquí y se enviarán cuando vuelva la conexión.",
    syncing: "Conexión restablecida. Sincronizando…",
    composerReason: "Sin conexión: hablar con el modelo necesita el servidor",
  },
};
